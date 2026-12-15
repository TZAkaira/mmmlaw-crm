import {
  DocumentCategory,
  DocumentFileType,
  DocumentStatus,
  DocumentVisibility,
  Prisma,
  UserRole,
} from '@prisma/client';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { getStorageProvider } from '../lib/storage';
import { logDocumentActionSafe } from './documentAuditService';
import { AuthUser, AccessError, assertDocumentAccess, getDocumentAccessWhere } from '../lib/documentAccess';

// ---------- helpers ----------

function mimeToFileType(mime: string): DocumentFileType {
  if (mime === 'application/pdf') return 'PDF';
  if (mime.includes('wordprocessingml') || mime === 'application/msword') return 'DOCX';
  if (mime.includes('spreadsheetml') || mime === 'application/vnd.ms-excel') return 'XLSX';
  if (mime.includes('presentationml') || mime === 'application/vnd.ms-powerpoint') return 'PPT';
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('video/')) return 'VIDEO';
  if (mime === 'text/plain') return 'TXT';
  return 'OTHER';
}

function buildStoragePath(fileName: string): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const uuid = crypto.randomUUID();
  return `${yyyy}/${mm}/${uuid}/${fileName}`;
}

// ---------- upload ----------

interface UploadDocumentInput {
  file: Buffer;
  fileName: string;
  mimeType: string;
  title: string;
  description?: string;
  category?: DocumentCategory;
  visibility?: DocumentVisibility;
  intakeRequestId?: string;
  caseId?: string;
  uploadedById: string;
  ipAddress?: string;
}

export async function uploadDocument(input: UploadDocumentInput) {
  const storage = getStorageProvider();
  const storagePath = buildStoragePath(input.fileName);
  await storage.upload(input.file, storagePath, input.mimeType);

  const checksum = crypto.createHash('sha256').update(input.file).digest('hex');

  const document = await prisma.$transaction(async (tx) => {
    const doc = await tx.document.create({
      data: {
        title: input.title,
        description: input.description || null,
        category: input.category || 'OTHER',
        status: 'PENDING_REVIEW',
        fileType: mimeToFileType(input.mimeType),
        visibility: input.visibility || 'CLIENT',
        intakeRequestId: input.intakeRequestId || null,
        caseId: input.caseId || null,
        uploadedById: input.uploadedById,
        fileName: input.fileName,
        filePath: storagePath,
        fileSize: input.file.length,
        mimeType: input.mimeType,
        checksum,
      },
    });

    const version = await tx.documentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: 1,
        fileName: input.fileName,
        filePath: storagePath,
        fileSize: input.file.length,
        mimeType: input.mimeType,
        checksum,
        uploadedById: input.uploadedById,
        changeNote: 'Original upload',
        isOriginal: true,
      },
    });

    await tx.document.update({
      where: { id: doc.id },
      data: { currentVersionId: version.id },
    });

    return { ...doc, currentVersionId: version.id };
  });

  await logDocumentActionSafe({
    documentId: document.id,
    action: 'UPLOADED',
    performedById: input.uploadedById,
    details: JSON.stringify({ fileName: input.fileName, category: input.category }),
    ipAddress: input.ipAddress,
  });

  return document;
}

// ---------- list ----------

interface ListDocumentsInput {
  role: UserRole;
  userId: string;
  caseId?: string;
  intakeRequestId?: string;
  category?: DocumentCategory;
  status?: DocumentStatus;
  visibility?: DocumentVisibility;
  page?: number;
  limit?: number;
}

export async function listDocuments(input: ListDocumentsInput) {
  const page = input.page || 1;
  const limit = input.limit || 50;
  const skip = (page - 1) * limit;

  // Role-scoped access filter (visibility tier + case ownership) is the access
  // boundary. The query params below only further narrow within what the user
  // is already allowed to see.
  const accessWhere = getDocumentAccessWhere({ userId: input.userId, role: input.role });

  const where: Prisma.DocumentWhereInput = {
    AND: [
      accessWhere,
      {
        ...(input.caseId ? { caseId: input.caseId } : {}),
        ...(input.intakeRequestId ? { intakeRequestId: input.intakeRequestId } : {}),
        ...(input.category ? { category: input.category } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.visibility ? { visibility: input.visibility } : {}),
      },
    ],
  };

  const [documents, total] = await Promise.all([
    prisma.document.findMany({
      where,
      include: {
        uploadedBy: {
          select: { id: true, fullName: true, role: true, avatar: true },
        },
        labelAssignments: {
          include: { label: true },
        },
        // Latest verify/reject action, so the conversation can show
        // "Verified by {name} · {date}" without an extra request.
        auditLogs: {
          where: { action: 'STATUS_CHANGED' },
          orderBy: { timestamp: 'desc' },
          take: 1,
          include: { performedBy: { select: { id: true, fullName: true, role: true } } },
        },
        // Case ref so clients can group documents per matter (per-case cards).
        case: { select: { id: true, caseNumber: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.document.count({ where }),
  ]);

  return { documents, total, page, limit, totalPages: Math.ceil(total / limit) };
}

// ---------- get detail ----------

export async function getDocumentDetail(documentId: string, user: AuthUser) {
  await assertDocumentAccess(documentId, user);
  return prisma.document.findUnique({
    where: { id: documentId },
    include: {
      uploadedBy: {
        select: { id: true, fullName: true, role: true, avatar: true },
      },
      versions: {
        include: {
          uploadedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
        orderBy: { versionNumber: 'desc' },
      },
      labelAssignments: {
        include: { label: true },
      },
      auditLogs: {
        include: {
          performedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
        orderBy: { timestamp: 'desc' },
        take: 50,
      },
      case: {
        select: { id: true, caseNumber: true, title: true },
      },
      intakeRequest: {
        select: { id: true, caseType: true, status: true },
      },
    },
  });
}

// ---------- update metadata ----------

interface UpdateDocumentInput {
  title?: string;
  description?: string;
  category?: DocumentCategory;
}

export async function updateDocumentMetadata(
  documentId: string,
  input: UpdateDocumentInput,
  user: AuthUser,
  ipAddress?: string
) {
  await assertDocumentAccess(documentId, user);
  const performedById = user.userId;
  const doc = await prisma.document.update({
    where: { id: documentId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
    },
  });

  if (input.category) {
    await logDocumentActionSafe({
      documentId,
      action: 'CATEGORIZED',
      performedById,
      details: JSON.stringify({ category: input.category }),
      ipAddress,
    });
  }

  return doc;
}

// ---------- change status ----------

export async function changeDocumentStatus(
  documentId: string,
  status: DocumentStatus,
  user: AuthUser,
  ipAddress?: string
) {
  const existing = await assertDocumentAccess(documentId, user);

  // Verification is the assigned EMPLOYEE's authority (admin may audit/override).
  // Managers supervise but do not verify, and clients never verify — a single
  // verification authority per the business model. Visibility is not enough; the
  // employee must actually be assigned to the case.
  if (user.role !== 'ADMIN') {
    const onCase = existing.caseId
      ? await prisma.case.findFirst({
          where: {
            id: existing.caseId,
            OR: [
              { assignedEmployeeId: user.userId },
              { assignedEmployees: { some: { employeeId: user.userId } } },
            ],
          },
          select: { id: true },
        })
      : null;
    if (!onCase) {
      throw new AccessError('Only the assigned employee can verify this case\'s documents', 403);
    }
  }

  const performedById = user.userId;
  const doc = await prisma.document.update({
    where: { id: documentId },
    data: { status },
  });

  await logDocumentActionSafe({
    documentId,
    action: 'STATUS_CHANGED',
    performedById,
    details: JSON.stringify({ newStatus: status }),
    ipAddress,
  });

  return doc;
}

// ---------- change visibility ----------

export async function changeDocumentVisibility(
  documentId: string,
  visibility: DocumentVisibility,
  user: AuthUser,
  ipAddress?: string
) {
  await assertDocumentAccess(documentId, user);
  const performedById = user.userId;
  const doc = await prisma.document.update({
    where: { id: documentId },
    data: { visibility },
  });

  await logDocumentActionSafe({
    documentId,
    action: 'VISIBILITY_CHANGED',
    performedById,
    details: JSON.stringify({ newVisibility: visibility }),
    ipAddress,
  });

  return doc;
}

// ---------- add version ----------

interface AddVersionInput {
  documentId: string;
  file: Buffer;
  fileName: string;
  mimeType: string;
  changeNote?: string;
  user: AuthUser;
  ipAddress?: string;
}

export async function addDocumentVersion(input: AddVersionInput) {
  await assertDocumentAccess(input.documentId, input.user);
  const uploadedById = input.user.userId;
  const storage = getStorageProvider();
  const storagePath = buildStoragePath(input.fileName);
  await storage.upload(input.file, storagePath, input.mimeType);
  const checksum = crypto.createHash('sha256').update(input.file).digest('hex');

  const result = await prisma.$transaction(async (tx) => {
    const lastVersion = await tx.documentVersion.findFirst({
      where: { documentId: input.documentId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });

    const newVersionNumber = (lastVersion?.versionNumber || 0) + 1;

    const version = await tx.documentVersion.create({
      data: {
        documentId: input.documentId,
        versionNumber: newVersionNumber,
        fileName: input.fileName,
        filePath: storagePath,
        fileSize: input.file.length,
        mimeType: input.mimeType,
        checksum,
        uploadedById,
        changeNote: input.changeNote || null,
        isOriginal: false,
      },
    });

    await tx.document.update({
      where: { id: input.documentId },
      data: {
        currentVersionId: version.id,
        fileName: input.fileName,
        filePath: storagePath,
        fileSize: input.file.length,
        mimeType: input.mimeType,
        checksum,
        fileType: mimeToFileType(input.mimeType),
      },
    });

    return version;
  });

  await logDocumentActionSafe({
    documentId: input.documentId,
    action: 'VERSION_ADDED',
    performedById: uploadedById,
    details: JSON.stringify({ versionNumber: result.versionNumber, changeNote: input.changeNote }),
    ipAddress: input.ipAddress,
  });

  return result;
}

// ---------- labels ----------

export async function addLabelToDocument(
  documentId: string,
  labelId: string,
  user: AuthUser,
  ipAddress?: string
) {
  await assertDocumentAccess(documentId, user);
  const assignedById = user.userId;
  const assignment = await prisma.documentLabelAssignment.create({
    data: { documentId, labelId, assignedById },
    include: { label: true },
  });

  await logDocumentActionSafe({
    documentId,
    action: 'LABELED',
    performedById: assignedById,
    details: JSON.stringify({ labelId, labelName: assignment.label.name }),
    ipAddress,
  });

  return assignment;
}

export async function removeLabelFromDocument(
  documentId: string,
  labelId: string,
  user: AuthUser
) {
  await assertDocumentAccess(documentId, user);
  await prisma.documentLabelAssignment.deleteMany({
    where: { documentId, labelId },
  });
}

// ---------- soft delete ----------

export async function softDeleteDocument(
  documentId: string,
  user: AuthUser,
  ipAddress?: string
) {
  await assertDocumentAccess(documentId, user);
  await prisma.document.update({
    where: { id: documentId },
    data: { deletedAt: new Date() },
  });

  await logDocumentActionSafe({
    documentId,
    action: 'DELETED',
    performedById: user.userId,
    ipAddress,
  });
}

// ---------- download ----------

export async function downloadDocument(
  documentId: string,
  user: AuthUser,
  ipAddress?: string
) {
  await assertDocumentAccess(documentId, user);
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { filePath: true, fileName: true, mimeType: true },
  });

  if (!doc) throw new Error('Document not found');

  const storage = getStorageProvider();
  const buffer = await storage.download(doc.filePath);

  await logDocumentActionSafe({
    documentId,
    action: 'DOWNLOADED',
    performedById: user.userId,
    ipAddress,
  });

  return { buffer, fileName: doc.fileName, mimeType: doc.mimeType };
}

export async function downloadVersion(documentId: string, versionId: string, user: AuthUser) {
  await assertDocumentAccess(documentId, user);
  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, documentId },
    select: { filePath: true, fileName: true, mimeType: true },
  });

  if (!version) throw new Error('Version not found');

  const storage = getStorageProvider();
  const buffer = await storage.download(version.filePath);

  return { buffer, fileName: version.fileName, mimeType: version.mimeType };
}

// ---------- link intake docs to case ----------

export async function linkIntakeDocumentsToCase(intakeRequestId: string, caseId: string) {
  await prisma.document.updateMany({
    where: { intakeRequestId, deletedAt: null },
    data: { caseId },
  });
}

// ---------- label CRUD ----------

export async function listLabels() {
  return prisma.documentLabel.findMany({ orderBy: { name: 'asc' } });
}

export async function createLabel(name: string, nameAr?: string, color?: string) {
  return prisma.documentLabel.create({
    data: { name, nameAr: nameAr || null, color: color || '#6B7280' },
  });
}

export async function updateLabel(id: string, data: { name?: string; nameAr?: string; color?: string }) {
  return prisma.documentLabel.update({ where: { id }, data });
}

export async function deleteLabel(id: string) {
  await prisma.documentLabelAssignment.deleteMany({ where: { labelId: id } });
  return prisma.documentLabel.delete({ where: { id } });
}
