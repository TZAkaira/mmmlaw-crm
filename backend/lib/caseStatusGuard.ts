// ============================================================================
// Closed-case business rule (BUG-2)
// ============================================================================
// A CLOSED case is read-only for new work: no new document requests, uploaded
// case documents, or tasks. One helper so the rule is enforced consistently and
// is a single-line change if the business later allows reopening.

import { prisma } from './prisma';

export class CaseClosedError extends Error {
  status = 409; // Conflict — the case's state prevents the action (not a permission issue).
  constructor(action = 'add new items') {
    super(`This case is closed. You cannot ${action} on a closed case; reopen it first.`);
    this.name = 'CaseClosedError';
  }
}

/** Throw CaseClosedError if the case exists and is CLOSED. No-op for null/missing caseId. */
export async function assertCaseOpen(caseId: string | null | undefined, action?: string): Promise<void> {
  if (!caseId) return;
  const c = await prisma.case.findUnique({ where: { id: caseId }, select: { status: true } });
  if (c?.status === 'CLOSED') throw new CaseClosedError(action);
}
