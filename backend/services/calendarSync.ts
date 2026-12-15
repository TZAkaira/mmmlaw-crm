// ============================================================================
// Calendar auto-event sync (Epic 5)
// ============================================================================
// Materializes CRM data (tasks, hearings, deadlines, doc-requests, POA, invoices,
// intake SLAs) into CalendarEvent rows — one row per (sourceType, sourceId,
// ownerUserId). Each syncFrom<Source>() recomputes the FULL desired owner set +
// fields and reconciles (create/update/remove), so reassignments move the event.
// Best-effort: never throws into the calling business mutation.

import { prisma } from '../lib/prisma';
import { defaultReminderMinutes, computeReminderAt, ReminderPolicy } from '../lib/calendarReminderDefaults';

type Kind = 'TASK' | 'COURT_HEARING' | 'CASE_DEADLINE' | 'DOC_REQUEST' | 'POA_EXPIRY' | 'DEADLINE';
type Status = 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

interface DesiredEvent {
  title: string;
  kind: Kind;
  status: Status;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW';
  startAt: Date;
  relatedCaseId?: string | null;
  relatedTaskId?: string | null;
  policy: ReminderPolicy;
  reminderMinutesBefore?: number; // overrides the policy default
}

/**
 * Reconcile the CalendarEvents for one source across its desired owner set.
 * `desired === null` (or empty owners) removes all events for the source.
 */
async function reconcile(
  sourceType: string,
  sourceId: string,
  owners: string[],
  desired: DesiredEvent | null,
): Promise<void> {
  try {
    const existing = await prisma.calendarEvent.findMany({ where: { sourceType, sourceId } });
    const wantOwners = desired ? [...new Set(owners.filter(Boolean))] : [];

    // Remove events whose owner is no longer desired (reassignment / source gone).
    const toRemove = existing.filter((e) => !wantOwners.includes(e.ownerUserId));
    if (toRemove.length) {
      await prisma.calendarEvent.deleteMany({ where: { id: { in: toRemove.map((e) => e.id) } } });
    }
    if (!desired) return;

    const minutes =
      desired.reminderMinutesBefore ?? defaultReminderMinutes(desired.policy);
    const reminderAt = computeReminderAt(desired.startAt, minutes);
    const now = new Date();

    for (const ownerUserId of wantOwners) {
      const prior = existing.find((e) => e.ownerUserId === ownerUserId);
      // Re-arm rule: clear reminderSentAt when reminderAt moves into the future.
      const reArm =
        reminderAt != null &&
        reminderAt.getTime() > now.getTime() &&
        (!prior || prior.reminderAt?.getTime() !== reminderAt.getTime());

      await prisma.calendarEvent.upsert({
        where: { sourceType_sourceId_ownerUserId: { sourceType, sourceId, ownerUserId } },
        create: {
          ownerUserId,
          title: desired.title,
          kind: desired.kind as any,
          status: desired.status as any,
          priority: (desired.priority || 'MEDIUM') as any,
          startAt: desired.startAt,
          relatedCaseId: desired.relatedCaseId ?? null,
          relatedTaskId: desired.relatedTaskId ?? null,
          sourceType,
          sourceId,
          reminderMinutesBefore: minutes,
          reminderAt,
        },
        update: {
          title: desired.title,
          kind: desired.kind as any,
          status: desired.status as any,
          priority: (desired.priority || 'MEDIUM') as any,
          startAt: desired.startAt,
          relatedCaseId: desired.relatedCaseId ?? null,
          relatedTaskId: desired.relatedTaskId ?? null,
          reminderMinutesBefore: minutes,
          reminderAt,
          ...(reArm ? { reminderSentAt: null } : {}),
        },
      });
    }
  } catch (err: any) {
    console.error(`[calendarSync] reconcile ${sourceType}:${sourceId} failed:`, err?.message);
  }
}

async function removeSource(sourceType: string, sourceId: string) {
  try {
    await prisma.calendarEvent.deleteMany({ where: { sourceType, sourceId } });
  } catch (err: any) {
    console.error(`[calendarSync] removeSource ${sourceType}:${sourceId} failed:`, err?.message);
  }
}

async function adminUserIds(): Promise<string[]> {
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
  return admins.map((a) => a.id);
}

// ---------- per-source sync ----------

export async function syncFromTask(taskId: string): Promise<void> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { id: true, title: true, deadline: true, status: true, priority: true, deletedAt: true,
      assignedToUserId: true, caseFromIntakeId: true, relatedCaseId: true },
  });
  if (!task || task.deletedAt || !task.deadline || !task.assignedToUserId) return removeSource('TASK', taskId);
  const status: Status = task.status === 'COMPLETED' ? 'COMPLETED'
    : task.status === 'CANCELLED' ? 'CANCELLED' : 'UPCOMING';
  await reconcile('TASK', taskId, [task.assignedToUserId], {
    title: task.title, kind: 'TASK', status, priority: task.priority as any, startAt: task.deadline,
    relatedTaskId: task.id, relatedCaseId: task.caseFromIntakeId || task.relatedCaseId, policy: 'TASK',
  });
}

export async function syncFromCase(caseId: string): Promise<void> {
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: { id: true, caseNumber: true, title: true, status: true, priority: true, deletedAt: true,
      nextHearing: true, estimatedConclusion: true, clientId: true,
      assignedEmployeeId: true, supervisorManagerId: true },
  });
  if (!c || c.deletedAt) { await removeSource('CASE_HEARING', caseId); await removeSource('CASE_DEADLINE', caseId); return; }
  const closed = c.status === 'CLOSED';
  const status: Status = closed ? 'COMPLETED' : 'UPCOMING';

  // Court hearing → employee + client + supervising manager
  if (c.nextHearing) {
    await reconcile('CASE_HEARING', caseId,
      [c.assignedEmployeeId, c.clientId, c.supervisorManagerId].filter(Boolean) as string[], {
        title: `Court hearing — ${c.title}`, kind: 'COURT_HEARING', status, priority: c.priority as any,
        startAt: c.nextHearing, relatedCaseId: caseId, policy: 'COURT_HEARING',
      });
  } else { await removeSource('CASE_HEARING', caseId); }

  // Case deadline → employee + supervising manager
  if (c.estimatedConclusion) {
    await reconcile('CASE_DEADLINE', caseId,
      [c.assignedEmployeeId, c.supervisorManagerId].filter(Boolean) as string[], {
        title: `Case deadline — ${c.title}`, kind: 'CASE_DEADLINE', status, priority: c.priority as any,
        startAt: c.estimatedConclusion, relatedCaseId: caseId, policy: 'CASE_DEADLINE',
      });
  } else { await removeSource('CASE_DEADLINE', caseId); }
}

export async function syncFromRequest(requestId: string): Promise<void> {
  const r = await prisma.requestedDocument.findUnique({
    where: { id: requestId },
    select: { id: true, title: true, dueDate: true, status: true, caseId: true,
      assignedToId: true, requestedById: true },
  });
  if (!r || !r.dueDate) return removeSource('DOC_REQUEST', requestId);
  const status: Status = r.status === 'FULFILLED' || r.status === 'WAIVED' ? 'COMPLETED'
    : r.status === 'CANCELLED' ? 'CANCELLED' : 'UPCOMING';
  await reconcile('DOC_REQUEST', requestId,
    [r.assignedToId, r.requestedById].filter(Boolean) as string[], {
      title: `Document due: ${r.title}`, kind: 'DOC_REQUEST', status, startAt: r.dueDate,
      relatedCaseId: r.caseId, policy: 'DOC_REQUEST',
    });
}

export async function syncFromPOA(poaId: string): Promise<void> {
  const p = await prisma.legalPOA.findUnique({
    where: { id: poaId },
    select: { id: true, poaType: true, status: true, expiresAt: true, updatedAt: true,
      caseId: true, agentId: true, principalId: true },
  });
  if (!p) { await removeSource('POA_EXPIRY', poaId); await removeSource('POA_TO_SIGN', poaId); return; }

  // Expiry reminder (agent + client) when there is an expiry date and it's active.
  if (p.expiresAt && p.status !== 'REVOKED') {
    const status: Status = p.status === 'EXPIRED' ? 'COMPLETED' : 'UPCOMING';
    await reconcile('POA_EXPIRY', poaId, [p.agentId, p.principalId].filter(Boolean) as string[], {
      title: `POA expires — ${p.poaType}`, kind: 'POA_EXPIRY', status, startAt: p.expiresAt,
      relatedCaseId: p.caseId, policy: 'POA_EXPIRY',
    });
  } else { await removeSource('POA_EXPIRY', poaId); }

  // "Sign your POA" nudge for the client while awaiting signature.
  if (p.status === 'PENDING_CLIENT') {
    const start = new Date(p.updatedAt.getTime() + 14 * 24 * 60 * 60 * 1000); // nominal 2-week window
    await reconcile('POA_TO_SIGN', poaId, [p.principalId], {
      title: `Sign & upload POA — ${p.poaType}`, kind: 'POA_EXPIRY', status: 'UPCOMING', startAt: start,
      relatedCaseId: p.caseId, policy: 'POA_TO_SIGN',
      reminderMinutesBefore: 12 * 24 * 60, // reminder ~2 days after sent
    });
  } else { await removeSource('POA_TO_SIGN', poaId); }
}

export async function syncFromInvoice(invoiceId: string): Promise<void> {
  const inv = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, invoiceNumber: true, dueDate: true, status: true, clientId: true },
  });
  if (!inv) return removeSource('INVOICE', invoiceId);
  const active = ['SENT', 'PENDING', 'OVERDUE', 'PARTIALLY_PAID'].includes(inv.status);
  if (!active) {
    // PAID/CANCELLED/etc — mark completed rather than vanish, then stop reminding.
    const done: Status = inv.status === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED';
    await reconcile('INVOICE', invoiceId, [inv.clientId, ...(await adminUserIds())], {
      title: `Invoice ${inv.invoiceNumber} ${inv.status.toLowerCase()}`, kind: 'DEADLINE', status: done,
      startAt: inv.dueDate, policy: 'INVOICE',
    });
    return;
  }
  await reconcile('INVOICE', invoiceId, [inv.clientId, ...(await adminUserIds())], {
    title: `Invoice ${inv.invoiceNumber} due`, kind: 'DEADLINE', status: 'UPCOMING',
    startAt: inv.dueDate, policy: 'INVOICE',
  });
}

export async function syncFromIntake(intakeId: string): Promise<void> {
  const i = await prisma.intakeRequest.findUnique({
    where: { id: intakeId },
    select: { id: true, status: true, reviewDeadline: true, assignedToManagerId: true, escalatedToAdminAt: true },
  });
  if (!i || !i.reviewDeadline) return removeSource('INTAKE_SLA', intakeId);
  const resolved = ['ACCEPTED', 'REJECTED', 'IN_PROGRESS', 'COMPLETED'].includes(i.status);
  if (resolved) return removeSource('INTAKE_SLA', intakeId);
  const owners = [
    i.assignedToManagerId,
    ...(i.escalatedToAdminAt ? await adminUserIds() : []),
  ].filter(Boolean) as string[];
  if (!owners.length) return removeSource('INTAKE_SLA', intakeId);
  await reconcile('INTAKE_SLA', intakeId, owners, {
    title: 'Intake review due (SLA)', kind: 'DEADLINE', status: 'UPCOMING',
    startAt: i.reviewDeadline, priority: 'HIGH', policy: 'INTAKE_SLA',
  });
}

// Fire-and-forget wrappers so business mutations never block/fail on calendar sync.
export const bgSync = {
  task: (id?: string | null) => { if (id) void syncFromTask(id); },
  case: (id?: string | null) => { if (id) void syncFromCase(id); },
  request: (id?: string | null) => { if (id) void syncFromRequest(id); },
  poa: (id?: string | null) => { if (id) void syncFromPOA(id); },
  invoice: (id?: string | null) => { if (id) void syncFromInvoice(id); },
  intake: (id?: string | null) => { if (id) void syncFromIntake(id); },
};
