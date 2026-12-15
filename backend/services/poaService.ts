import { POAStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getCaseVisibilityWhere } from '../lib/caseAccess';
import { AuthUser, assertCaseAccess } from '../lib/documentAccess';
import { emitNotification } from './notificationService';
import { logDocumentActionSafe } from './documentAuditService';
import { uploadDocument } from './documentService';
import { bgSync } from './calendarSync';
import { makePdf } from '../lib/makePdf';

// Concurrency-safe POA number: one atomic per-year increment on Counter.
// ON CONFLICT DO UPDATE ... RETURNING is atomic, so concurrent creates never collide.
export async function generatePOANumber(): Promise<string> {
  const year = new Date().getFullYear();
  const key = `POA-${year}`;
  const rows = await prisma.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "value", "updatedAt") VALUES (${key}, 1, NOW())
    ON CONFLICT ("key") DO UPDATE SET "value" = "Counter"."value" + 1, "updatedAt" = NOW()
    RETURNING "value"`;
  return `${key}-${String(rows[0].value).padStart(5, '0')}`;
}

// ---------- create POA ----------

interface CreatePOAInput {
  caseId: string;
  poaType: string;
  poaTypeAr?: string;
  scope: string;
  principalId: string; // Client
  agentId: string;     // Employee/Attorney
  requestedById: string;
  expiresAt?: Date;
  // Optional UNSIGNED POA the employee uploads so the client can download + sign.
  file?: Buffer;
  fileName?: string;
  mimeType?: string;
  ipAddress?: string;
}

export async function createPOA(input: CreatePOAInput) {
  // If the employee attached an unsigned POA, store it and link it so the client
  // has something to download and sign.
  let documentId: string | null = null;
  if (input.file && input.fileName) {
    const doc = await uploadDocument({
      file: input.file,
      fileName: input.fileName,
      mimeType: input.mimeType || 'application/pdf',
      title: `POA (unsigned) - ${input.poaType}`,
      category: 'POWER_OF_ATTORNEY',
      caseId: input.caseId,
      uploadedById: input.requestedById,
      ipAddress: input.ipAddress,
    });
    documentId = doc.id;
  }

  const poaNumber = await generatePOANumber();
  const created = await prisma.legalPOA.create({
    data: {
      caseId: input.caseId,
      poaNumber,
      poaType: input.poaType,
      poaTypeAr: input.poaTypeAr || null,
      scope: input.scope,
      principalId: input.principalId,
      agentId: input.agentId,
      requestedById: input.requestedById,
      status: 'DRAFT',
      expiresAt: input.expiresAt || null,
      documentId,
    },
    include: {
      principal: {
        select: { id: true, fullName: true, email: true },
      },
      agent: {
        select: { id: true, fullName: true, email: true },
      },
      case: {
        select: { id: true, caseNumber: true, title: true },
      },
    },
  });
  bgSync.poa(created.id); // POA expiry / sign-nudge calendar events
  return created;
}

// ---------- list ----------

interface ListPOAInput {
  caseId?: string;
  principalId?: string;
  agentId?: string;
  status?: POAStatus;
  role: string;
  userId: string;
}

export async function listPOAs(input: ListPOAInput) {
  const where: any = {};

  if (input.caseId) where.caseId = input.caseId;
  if (input.status) where.status = input.status;

  // Role-based filtering — case is the access boundary.
  if (input.role === 'CLIENT') {
    where.principalId = input.userId;
  } else if (input.role === 'EMPLOYEE') {
    where.OR = [
      { agentId: input.userId },
      { requestedById: input.userId },
    ];
  } else if (input.role === 'MANAGER') {
    // Managers only see POAs on cases they supervise/created — not all POAs.
    where.case = getCaseVisibilityWhere({ userId: input.userId, role: input.role });
  }
  // ADMIN sees all (optionally filtered by caseId)

  if (input.principalId) where.principalId = input.principalId;
  if (input.agentId) where.agentId = input.agentId;

  return prisma.legalPOA.findMany({
    where,
    include: {
      principal: {
        select: { id: true, fullName: true, email: true },
      },
      agent: {
        select: { id: true, fullName: true, email: true },
      },
      requestedBy: {
        select: { id: true, fullName: true },
      },
      case: {
        select: { id: true, caseNumber: true, title: true },
      },
      document: {
        select: { id: true, title: true, fileName: true, status: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

// ---------- get detail ----------

export async function getPOADetail(poaId: string, user: AuthUser) {
  const poa = await prisma.legalPOA.findUnique({
    where: { id: poaId },
    include: {
      principal: {
        select: { id: true, fullName: true, email: true, phone: true },
      },
      agent: {
        select: { id: true, fullName: true, email: true, phone: true },
      },
      requestedBy: {
        select: { id: true, fullName: true },
      },
      case: {
        select: { id: true, caseNumber: true, title: true },
      },
      document: {
        include: {
          versions: {
            orderBy: { versionNumber: 'desc' },
          },
        },
      },
    },
  });

  if (!poa) return null;

  // Access boundary: visible if user can see the case, or is the principal/agent.
  if (
    user.role !== 'ADMIN' &&
    poa.principalId !== user.userId &&
    poa.agentId !== user.userId
  ) {
    await assertCaseAccess(poa.caseId, user);
  }

  return poa;
}

// ---------- update ----------

interface UpdatePOAInput {
  poaType?: string;
  poaTypeAr?: string;
  scope?: string;
  najizReferenceNumber?: string;
  najizCaseNumber?: string;
  najizNotes?: string;
  expiresAt?: Date;
}

export async function updatePOA(poaId: string, input: UpdatePOAInput) {
  return prisma.legalPOA.update({
    where: { id: poaId },
    data: {
      ...(input.poaType !== undefined ? { poaType: input.poaType } : {}),
      ...(input.poaTypeAr !== undefined ? { poaTypeAr: input.poaTypeAr } : {}),
      ...(input.scope !== undefined ? { scope: input.scope } : {}),
      ...(input.najizReferenceNumber !== undefined ? { najizReferenceNumber: input.najizReferenceNumber } : {}),
      ...(input.najizCaseNumber !== undefined ? { najizCaseNumber: input.najizCaseNumber } : {}),
      ...(input.najizNotes !== undefined ? { najizNotes: input.najizNotes } : {}),
      ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    },
  });
}

// ---------- status transitions ----------

export async function sendPOAToClient(poaId: string, performedById: string) {
  const poa = await prisma.legalPOA.findUnique({ where: { id: poaId } });
  if (!poa || poa.status !== 'DRAFT') throw new Error('POA must be in DRAFT status');

  const updated = await prisma.legalPOA.update({
    where: { id: poaId },
    data: { status: 'PENDING_CLIENT' },
  });

  // Notify the client (principal) that a POA is ready for them to download, sign
  // and upload, with a deep link into their case.
  await emitNotification({
    userId: poa.principalId,
    type: 'APPROVAL_NEEDED',
    title: 'Power of Attorney to sign',
    description: `Please download, sign and upload the "${poa.poaType}" power of attorney.`,
    priority: 'HIGH',
    relatedEntityType: 'CASE',
    relatedEntityId: poa.caseId,
    actionUrl: `/portal/cases/${poa.caseId}`,
  });

  bgSync.poa(poaId);
  return updated;
}

interface ClientUploadPOAInput {
  poaId: string;
  file: Buffer;
  fileName: string;
  mimeType: string;
  uploadedById: string;
  ipAddress?: string;
}

export async function clientUploadSignedPOA(input: ClientUploadPOAInput) {
  const poa = await prisma.legalPOA.findUnique({ where: { id: input.poaId } });
  if (!poa) throw new Error('POA not found');
  if (poa.status !== 'PENDING_CLIENT') throw new Error('POA is not awaiting client upload');

  const document = await uploadDocument({
    file: input.file,
    fileName: input.fileName,
    mimeType: input.mimeType,
    title: `POA - ${poa.poaType}`,
    category: 'POWER_OF_ATTORNEY',
    caseId: poa.caseId,
    uploadedById: input.uploadedById,
    ipAddress: input.ipAddress,
  });

  const updated = await prisma.legalPOA.update({
    where: { id: input.poaId },
    data: {
      status: 'CLIENT_UPLOADED',
      documentId: document.id,
    },
  });

  await logDocumentActionSafe({
    documentId: document.id,
    action: 'POA_SIGNED',
    performedById: input.uploadedById,
    details: JSON.stringify({ poaId: input.poaId }),
    ipAddress: input.ipAddress,
  });

  // Notify the agent + whoever initiated the POA that the client has uploaded
  // the signed document and it needs review/approval (plan F4).
  await emitNotification({
    userId: [poa.agentId, poa.requestedById],
    type: 'APPROVAL_NEEDED',
    title: 'Signed POA uploaded',
    description: `The client uploaded a signed "${poa.poaType}" power of attorney. It is ready for review.`,
    priority: 'HIGH',
    relatedEntityType: 'DOCUMENT',
    relatedEntityId: document.id,
  });

  bgSync.poa(input.poaId);
  return updated;
}

// ---------- simulated e-sign (demo / webhook-ready) ----------
// Shaped like a provider webhook handler: a real e-sign callback would replace
// the trigger and pass the returned signed PDF instead of a generated placeholder.
// This transitions PENDING_CLIENT -> CLIENT_UPLOADED and notifies the agent, but
// does NOT unlock the case: the employee must still verify (approvePOA -> APPROVED).
export async function simulateSignature(poaId: string, performedById: string, ipAddress?: string) {
  const poa = await prisma.legalPOA.findUnique({
    where: { id: poaId },
    include: { case: { select: { caseNumber: true } } },
  });
  if (!poa) throw new Error('POA not found');
  if (poa.status !== 'PENDING_CLIENT') throw new Error('POA is not awaiting client signature');

  const pdf = makePdf(
    `Signed Power of Attorney — ${poa.poaType}`,
    `Simulated e-signature for case ${poa.case?.caseNumber ?? poa.caseId} on ${new Date().toISOString()}.`,
  );

  const document = await uploadDocument({
    file: pdf,
    fileName: `poa-signed-${poa.poaNumber ?? poaId}.pdf`,
    mimeType: 'application/pdf',
    title: `POA (signed) - ${poa.poaType}`,
    category: 'POWER_OF_ATTORNEY',
    caseId: poa.caseId,
    uploadedById: performedById,
    ipAddress,
  });

  const updated = await prisma.legalPOA.update({
    where: { id: poaId },
    data: { status: 'CLIENT_UPLOADED', documentId: document.id },
  });

  await logDocumentActionSafe({
    documentId: document.id,
    action: 'POA_SIGNED',
    performedById,
    details: JSON.stringify({ poaId, simulated: true }),
    ipAddress,
  });

  // Same downstream signal as a real client upload: agent + initiator review it.
  await emitNotification({
    userId: [poa.agentId, poa.requestedById],
    type: 'APPROVAL_NEEDED',
    title: 'Signed POA uploaded',
    description: `A signed "${poa.poaType}" power of attorney (simulated e-signature) is ready for review.`,
    priority: 'HIGH',
    relatedEntityType: 'DOCUMENT',
    relatedEntityId: document.id,
  });

  bgSync.poa(poaId);
  return updated;
}

export async function approvePOA(
  poaId: string,
  performedById: string,
  najizReferenceNumber?: string,
  najizCaseNumber?: string,
  ipAddress?: string
) {
  const poa = await prisma.legalPOA.findUnique({ where: { id: poaId } });
  if (!poa) throw new Error('POA not found');
  if (poa.status !== 'CLIENT_UPLOADED' && poa.status !== 'UNDER_REVIEW') {
    throw new Error('POA is not in a reviewable state');
  }

  // CONC-2: atomic status transition. Only the first concurrent approve flips the
  // status; a simultaneous second approve matches 0 rows and is rejected — so the
  // downstream notifications/audit below run exactly once (no double-apply).
  const claim = await prisma.legalPOA.updateMany({
    where: { id: poaId, status: { in: ['CLIENT_UPLOADED', 'UNDER_REVIEW'] } },
    data: {
      status: 'APPROVED',
      issuedAt: new Date(),
      ...(najizReferenceNumber ? { najizReferenceNumber } : {}),
      ...(najizCaseNumber ? { najizCaseNumber } : {}),
    },
  });
  if (claim.count === 0) {
    throw new Error('POA is not in a reviewable state'); // a concurrent verify already approved it
  }
  const updated = await prisma.legalPOA.findUnique({ where: { id: poaId } });
  if (!updated) throw new Error('POA not found');

  if (poa.documentId) {
    await logDocumentActionSafe({
      documentId: poa.documentId,
      action: 'POA_APPROVED',
      performedById,
      details: JSON.stringify({ poaId, najizReferenceNumber }),
      ipAddress,
    });
  }

  // Notify the supervising manager (oversight) and the client (POA is active).
  const caseRow = await prisma.case.findUnique({
    where: { id: poa.caseId },
    select: { supervisorManagerId: true, caseNumber: true },
  });
  const recipients = [caseRow?.supervisorManagerId, poa.principalId].filter(
    (uid): uid is string => !!uid && uid !== performedById
  );
  if (recipients.length > 0) {
    await emitNotification({
      userId: recipients,
      type: 'CASE_UPDATE',
      title: 'Power of Attorney approved',
      description: `The "${poa.poaType}" power of attorney has been verified and is now active.`,
      relatedEntityType: 'CASE',
      relatedEntityId: poa.caseId,
      actionUrl: caseRow ? `/manager/cases/${poa.caseId}` : undefined,
    });
  }

  bgSync.poa(poaId);
  return updated;
}

export async function revokePOA(
  poaId: string,
  reason: string,
  performedById: string,
  ipAddress?: string
) {
  const poa = await prisma.legalPOA.findUnique({ where: { id: poaId } });
  if (!poa) throw new Error('POA not found');

  const updated = await prisma.legalPOA.update({
    where: { id: poaId },
    data: {
      status: 'REVOKED',
      revokedAt: new Date(),
      revokedReason: reason,
    },
  });

  if (poa.documentId) {
    await logDocumentActionSafe({
      documentId: poa.documentId,
      action: 'POA_REVOKED',
      performedById,
      details: JSON.stringify({ poaId, reason }),
      ipAddress,
    });
  }

  bgSync.poa(poaId);
  return updated;
}

export async function markExpiredPOAs() {
  const result = await prisma.legalPOA.updateMany({
    where: {
      status: 'APPROVED',
      expiresAt: { lt: new Date() },
    },
    data: { status: 'EXPIRED' },
  });
  return result.count;
}
