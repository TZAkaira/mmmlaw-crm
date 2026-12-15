// ============================================================================
// POA signature gate (Epic 6A)
// ============================================================================
// A case's Court / Parties / Hearing stay LOCKED until it has a VERIFIED POA
// (status APPROVED). One helper so the threshold is a single-line change.

import { prisma } from './prisma';

/** Fields whose editing is gated behind an approved POA. */
export const GATED_CASE_FIELDS = ['court', 'nextHearing', 'opposingParty'] as const;

/** True once the case has at least one APPROVED (verified) POA. */
export async function isCaseUnlocked(caseId: string): Promise<boolean> {
  const approved = await prisma.legalPOA.count({ where: { caseId, status: 'APPROVED' } });
  return approved > 0;
}

export class CaseLockedError extends Error {
  status = 403;
  constructor() {
    super('Court, parties and hearing are locked until the case POA is verified (approved).');
    this.name = 'CaseLockedError';
  }
}

/**
 * Throw if the incoming update changes any gated field on a locked case.
 * `changing` = the set of gated fields whose value actually differs from current.
 * Admins bypass the gate (override).
 */
export async function assertCaseUnlockedForGatedChange(
  caseId: string,
  changing: string[],
  role: string,
): Promise<void> {
  if (role === 'ADMIN') return;
  const gatedTouched = changing.filter((f) => (GATED_CASE_FIELDS as readonly string[]).includes(f));
  if (gatedTouched.length === 0) return;
  if (!(await isCaseUnlocked(caseId))) throw new CaseLockedError();
}
