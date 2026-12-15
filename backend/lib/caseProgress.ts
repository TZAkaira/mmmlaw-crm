import { prisma } from './prisma';

/**
 * Case progress is DERIVED from its tasks (plan §0.4 — derived over duplicated
 * state). `Case.totalTasks/completedTasks/progressPercentage` are a denormalized
 * cache recomputed here whenever a task linked to the case is created, updated,
 * or deleted. A task may be linked via either `caseFromIntakeId` (new system) or
 * `relatedCaseId` (legacy), so both are counted.
 *
 * Best-effort: never throws into the caller — a progress-cache miss must not fail
 * the underlying task mutation.
 */
export async function recomputeCaseProgress(caseId: string): Promise<void> {
  if (!caseId) return;
  try {
    const where = {
      deletedAt: null,
      OR: [{ caseFromIntakeId: caseId }, { relatedCaseId: caseId }],
    };
    const [total, completed] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.count({ where: { ...where, status: 'COMPLETED' } }),
    ]);
    const progressPercentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    await prisma.case.update({
      where: { id: caseId },
      data: { totalTasks: total, completedTasks: completed, progressPercentage },
    });
  } catch (err: any) {
    console.error('[caseProgress] Failed to recompute progress for case', caseId, err?.message);
  }
}

/**
 * Display progress for a case, derived honestly (never a UI placeholder):
 *  - if the case has tasks, progress is the real task-completion percentage;
 *  - if it has NO tasks yet, fall back to a workflow-stage baseline so a freshly
 *    opened case reflects where it is in the lifecycle instead of a flat 0%;
 *  - a CLOSED case is always 100%.
 * Computed server-side so every role/screen reads the same number.
 */
export function displayProgress(c: {
  status?: string | null;
  totalTasks?: number | null;
  completedTasks?: number | null;
  progressPercentage?: number | null;
}): number {
  if (c.status === 'CLOSED') return 100;
  if ((c.totalTasks ?? 0) > 0) {
    return Math.max(0, Math.min(100, c.progressPercentage ?? 0));
  }
  switch (c.status) {
    case 'PENDING': return 5;
    case 'ACTIVE': return 25;
    case 'DELAYED': return 25;
    case 'UNDER_REVIEW': return 75;
    default: return 0;
  }
}

/** Recompute progress for several cases (deduped, nulls skipped). */
export async function recomputeCasesProgress(
  caseIds: Array<string | null | undefined>
): Promise<void> {
  const unique = [...new Set(caseIds.filter((id): id is string => !!id))];
  await Promise.all(unique.map((id) => recomputeCaseProgress(id)));
}
