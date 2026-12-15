import { DocumentCategory, RequestedDocumentStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getCaseVisibilityWhere } from '../lib/caseAccess';
import { AuthUser, assertCaseAccess } from '../lib/documentAccess';
import { logDocumentActionSafe } from './documentAuditService';
import { uploadDocument } from './documentService';
import { emitNotification } from './notificationService';
import { createNotificationMessage } from '../lib/notificationCategory';

// ---------- create request ----------

interface CreateDocumentRequestInput {
  caseId: string;
  title: string;
  description?: string;
  category?: DocumentCategory;
  assignedToId: string;
  dueDate: Date;
  requestedById: string;
}

export async function createDocumentRequest(input: CreateDocumentRequestInput) {
  return prisma.requestedDocument.create({
    data: {
      caseId: input.caseId,
      title: input.title,
      description: input.description || null,
      category: input.category || 'OTHER',
      assignedToId: input.assignedToId,
      dueDate: input.dueDate,
      requestedById: input.requestedById,
      status: 'PENDING',
    },
    include: {
      requestedBy: {
        select: { id: true, fullName: true, role: true },
      },
      assignedTo: {
        select: { id: true, fullName: true, role: true },
      },
    },
  });
}

// ---------- list ----------

interface ListDocumentRequestsInput {
  caseId?: string;
  assignedToId?: string;
  requestedById?: string;
  status?: RequestedDocumentStatus;
  overdueOnly?: boolean;
  user: AuthUser;
}

export async function listDocumentRequests(input: ListDocumentRequestsInput) {
  const filters: any = {};

  if (input.caseId) filters.caseId = input.caseId;
  if (input.assignedToId) filters.assignedToId = input.assignedToId;
  if (input.requestedById) filters.requestedById = input.requestedById;
  if (input.status) filters.status = input.status;
  if (input.overdueOnly) {
    filters.status = 'PENDING';
    filters.dueDate = { lt: new Date() };
  }

  // Access boundary: a request is visible if the user can see its case, or it
  // is directly assigned to them. ADMIN sees all.
  const where: any =
    input.user.role === 'ADMIN'
      ? filters
      : {
          AND: [
            filters,
            {
              OR: [
                { case: getCaseVisibilityWhere(input.user) },
                { assignedToId: input.user.userId },
              ],
            },
          ],
        };

  return prisma.requestedDocument.findMany({
    where,
    include: {
      requestedBy: {
        select: { id: true, fullName: true, role: true },
      },
      assignedTo: {
        select: { id: true, fullName: true, role: true },
      },
      fulfilledDocument: {
        select: { id: true, title: true, fileName: true, status: true },
      },
      case: {
        select: { id: true, caseNumber: true, title: true },
      },
    },
    orderBy: { dueDate: 'asc' },
  });
}

// ---------- get detail ----------

export async function getDocumentRequestDetail(requestId: string, user: AuthUser) {
  const request = await prisma.requestedDocument.findUnique({
    where: { id: requestId },
    include: {
      requestedBy: {
        select: { id: true, fullName: true, role: true, avatar: true },
      },
      assignedTo: {
        select: { id: true, fullName: true, role: true, avatar: true },
      },
      fulfilledDocument: true,
      case: {
        select: { id: true, caseNumber: true, title: true },
      },
    },
  });

  if (!request) return null;

  // Access boundary: visible if user can see the case or is the assignee.
  if (user.role !== 'ADMIN' && request.assignedToId !== user.userId) {
    await assertCaseAccess(request.caseId, user);
  }

  return request;
}

// ---------- update ----------

interface UpdateDocumentRequestInput {
  title?: string;
  description?: string;
  dueDate?: Date;
  category?: DocumentCategory;
}

export async function updateDocumentRequest(requestId: string, input: UpdateDocumentRequestInput) {
  return prisma.requestedDocument.update({
    where: { id: requestId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
    },
  });
}

// ---------- fulfill ----------

interface FulfillDocumentRequestInput {
  requestId: string;
  file: Buffer;
  fileName: string;
  mimeType: string;
  user: AuthUser;
  ipAddress?: string;
}

export async function fulfillDocumentRequest(input: FulfillDocumentRequestInput) {
  const request = await prisma.requestedDocument.findUnique({
    where: { id: input.requestId },
    select: {
      id: true,
      caseId: true,
      title: true,
      category: true,
      status: true,
      assignedToId: true,
      requestedById: true,
    },
  });

  if (!request) throw new Error('Document request not found');

  // Access boundary: only the assignee, or someone who can see the case, may fulfill.
  if (input.user.role !== 'ADMIN' && request.assignedToId !== input.user.userId) {
    await assertCaseAccess(request.caseId, input.user);
  }

  if (request.status !== 'PENDING' && request.status !== 'OVERDUE') {
    throw new Error('Document request is not in a fulfillable state');
  }

  // Upload the document
  const document = await uploadDocument({
    file: input.file,
    fileName: input.fileName,
    mimeType: input.mimeType,
    title: request.title,
    category: request.category,
    caseId: request.caseId,
    uploadedById: input.user.userId,
    ipAddress: input.ipAddress,
  });

  // Mark request as fulfilled
  const updated = await prisma.requestedDocument.update({
    where: { id: input.requestId },
    data: {
      status: 'FULFILLED',
      fulfilledAt: new Date(),
      fulfilledDocumentId: document.id,
    },
    include: {
      fulfilledDocument: {
        select: { id: true, title: true, fileName: true },
      },
    },
  });

  await logDocumentActionSafe({
    documentId: document.id,
    action: 'REQUEST_FULFILLED',
    performedById: input.user.userId,
    details: JSON.stringify({ requestId: input.requestId, requestTitle: request.title }),
    ipAddress: input.ipAddress,
  });

  // Notify whoever requested the document that it has been provided (plan F4).
  // Skip if the requester fulfilled it themselves.
  if (request.requestedById && request.requestedById !== input.user.userId) {
    const uploader = await prisma.user.findUnique({
      where: { id: input.user.userId },
      select: { fullName: true },
    });
    await emitNotification({
      userId: request.requestedById,
      type: 'CASE_UPDATE',
      title: createNotificationMessage({
        actor: uploader?.fullName || 'Someone',
        action: 'uploaded',
        target: request.title,
      }),
      description: 'The document you requested has been provided.',
      relatedEntityType: 'DOCUMENT',
      relatedEntityId: document.id,
      actionUrl: `/dashboard/cases/${request.caseId}`,
    });
  }

  return updated;
}

// ---------- cancel ----------

export async function cancelDocumentRequest(
  requestId: string,
  reason: string,
  performedById: string
) {
  return prisma.requestedDocument.update({
    where: { id: requestId },
    data: {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancelledReason: reason,
    },
  });
}

// ---------- waive ----------

export async function waiveDocumentRequest(
  requestId: string,
  reason: string,
  performedById: string
) {
  return prisma.requestedDocument.update({
    where: { id: requestId },
    data: {
      status: 'WAIVED',
      waivedReason: reason,
    },
  });
}

// ---------- mark overdue (for cron) ----------

export async function markOverdueDocumentRequests() {
  const result = await prisma.requestedDocument.updateMany({
    where: {
      status: 'PENDING',
      dueDate: { lt: new Date() },
    },
    data: { status: 'OVERDUE' },
  });

  return result.count;
}
