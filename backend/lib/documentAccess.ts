import { DocumentVisibility, Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { getCaseVisibilityWhere } from './caseAccess';

export interface AuthUser {
  userId: string;
  role: string;
}

/**
 * Error carrying an HTTP status so routes can map authorization failures
 * to 403/404 instead of a generic 500.
 */
export class AccessError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.name = 'AccessError';
    this.status = status;
  }
}

/** Visibility tiers each role is permitted to see. */
function visibilityTiersFor(role: string): DocumentVisibility[] {
  switch (role) {
    case 'MANAGER':
      return ['CLIENT', 'INTERNAL', 'MANAGEMENT_ONLY'];
    case 'EMPLOYEE':
      return ['CLIENT', 'INTERNAL'];
    case 'CLIENT':
      return ['CLIENT'];
    default:
      return [];
  }
}

/**
 * Prisma where that scopes a Document by BOTH the role's visibility tier AND
 * case ownership. Case is the central access boundary — a user may only see a
 * document if they can see the case it belongs to (or, for orphan/intake docs,
 * if they uploaded it or it belongs to their intake).
 */
export function getDocumentAccessWhere(user?: AuthUser): Prisma.DocumentWhereInput {
  if (!user) {
    return { id: '__NO_ACCESS__' };
  }

  if (user.role === 'ADMIN') {
    return { deletedAt: null };
  }

  const tiers = visibilityTiersFor(user.role);
  if (tiers.length === 0) {
    return { id: '__NO_ACCESS__' };
  }

  const ownership: Prisma.DocumentWhereInput[] = [
    { case: getCaseVisibilityWhere(user) },
    { uploadedById: user.userId },
  ];

  if (user.role === 'CLIENT') {
    ownership.push({ intakeRequest: { clientId: user.userId } });
  }

  // Managers must be able to review the ORIGINAL intake documents before a case
  // exists (F13 review drawer). Mirror the intake-view rule: an intake assigned
  // to them, or one they previously managed. Once a case is created the docs are
  // re-linked and covered by the `case` ownership branch above.
  if (user.role === 'MANAGER') {
    ownership.push({
      intakeRequest: {
        OR: [
          { assignedToManagerId: user.userId },
          { previousManagerId: user.userId },
        ],
      },
    });
  }

  return {
    deletedAt: null,
    visibility: { in: tiers },
    OR: ownership,
  };
}

/**
 * Returns the document if the user may access it, otherwise throws AccessError.
 * Use before any detail/download/mutation on a single document.
 */
export async function assertDocumentAccess(documentId: string, user?: AuthUser) {
  const doc = await prisma.document.findFirst({
    where: { AND: [{ id: documentId }, getDocumentAccessWhere(user)] },
  });
  if (!doc) {
    throw new AccessError('You do not have access to this document', 403);
  }
  return doc;
}

/**
 * Throws AccessError unless the user may attach a document to the given intake.
 * Clients/employees may only upload to their own intake; managers/admins may
 * upload to any intake (they triage them).
 */
export async function assertIntakeUploadAccess(intakeId: string, user?: AuthUser): Promise<void> {
  if (!user) {
    throw new AccessError('Authentication required', 401);
  }
  if (user.role === 'ADMIN' || user.role === 'MANAGER') {
    return;
  }
  const intake = await prisma.intakeRequest.findUnique({
    where: { id: intakeId },
    select: { clientId: true },
  });
  if (!intake) {
    throw new AccessError('Intake request not found', 404);
  }
  if (intake.clientId !== user.userId) {
    throw new AccessError('You do not have access to this intake request', 403);
  }
}

/**
 * Throws AccessError unless the user can see the given case. Reused by document
 * request and POA guards (case is their access boundary too).
 */
export async function assertCaseAccess(caseId: string, user?: AuthUser): Promise<void> {
  if (!user) {
    throw new AccessError('Authentication required', 401);
  }
  if (user.role === 'ADMIN') {
    return;
  }
  const count = await prisma.case.count({
    where: { AND: [{ id: caseId }, getCaseVisibilityWhere(user)] },
  });
  if (count === 0) {
    throw new AccessError('You do not have access to this case', 403);
  }
}
