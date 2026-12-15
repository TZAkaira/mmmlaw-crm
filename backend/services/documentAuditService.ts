import { DocumentAuditAction } from '@prisma/client';
import { prisma } from '../lib/prisma';

interface DocumentAuditInput {
  documentId: string;
  action: DocumentAuditAction;
  performedById: string;
  details?: string | null;
  ipAddress?: string | null;
}

export async function logDocumentAction(input: DocumentAuditInput): Promise<void> {
  await prisma.documentAuditLog.create({
    data: {
      documentId: input.documentId,
      action: input.action,
      performedById: input.performedById,
      details: input.details || null,
      ipAddress: input.ipAddress || null,
    },
  });
}

export async function logDocumentActionSafe(input: DocumentAuditInput): Promise<void> {
  try {
    await logDocumentAction(input);
  } catch (error) {
    console.error('[DocumentAudit] Failed to log action:', error);
  }
}

export async function getDocumentAuditTrail(documentId: string) {
  return prisma.documentAuditLog.findMany({
    where: { documentId },
    include: {
      performedBy: {
        select: { id: true, fullName: true, role: true, avatar: true },
      },
    },
    orderBy: { timestamp: 'desc' },
  });
}
