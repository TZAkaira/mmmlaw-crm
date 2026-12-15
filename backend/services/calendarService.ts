// ============================================================================
// Calendar service (Epic 5) — manual events, shared reminders, reminder dispatch
// ============================================================================

import { prisma } from '../lib/prisma';
import { computeReminderAt } from '../lib/calendarReminderDefaults';
import { emitNotification } from './notificationService';

const MANUAL_KINDS = ['MANUAL', 'MEETING'];

function fmtDate(d: Date): string {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Where should a reminder for this event take the user?
function actionUrlFor(e: { relatedTaskId?: string | null; relatedCaseId?: string | null }, role: string): string {
  if (e.relatedTaskId) return `/workspace/task/${e.relatedTaskId}`;
  if (e.relatedCaseId) {
    if (role === 'CLIENT') return `/portal/cases/${e.relatedCaseId}`;
    if (role === 'MANAGER') return `/manager/cases/${e.relatedCaseId}`;
    if (role === 'ADMIN') return `/dashboard/cases/${e.relatedCaseId}`;
    return `/workspace/cases/${e.relatedCaseId}`;
  }
  return calendarPathFor(role);
}

function calendarPathFor(role: string): string {
  switch (role) {
    case 'CLIENT': return '/portal/calendar';
    case 'MANAGER': return '/manager/calendar';
    case 'ADMIN': return '/dashboard/calendar';
    default: return '/workspace/calendar';
  }
}

export async function listEvents(userId: string, from?: Date, to?: Date) {
  return prisma.calendarEvent.findMany({
    where: {
      ownerUserId: userId,
      ...(from || to ? { startAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    },
    include: { relatedCase: { select: { id: true, caseNumber: true, title: true } } },
    orderBy: { startAt: 'asc' },
  });
}

interface CreateManualInput {
  title: string;
  description?: string;
  startAt: Date;
  allDay?: boolean;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW';
  reminderMinutesBefore?: number | null;
  relatedCaseId?: string | null;
  audience?: 'JUST_ME' | 'CLIENT' | 'TEAM' | 'CLIENT_TEAM';
}

/** Resolve the extra owners for a shared manual reminder from its case. */
async function resolveShareParticipants(
  caseId: string,
  audience: string,
  creatorId: string,
): Promise<string[]> {
  const c = await prisma.case.findUnique({
    where: { id: caseId },
    select: {
      clientId: true, assignedEmployeeId: true, supervisorManagerId: true,
      assignedEmployees: { select: { employeeId: true } },
    },
  });
  if (!c) return [];
  const ids: string[] = [];
  if (audience === 'CLIENT' || audience === 'CLIENT_TEAM') ids.push(c.clientId);
  if (audience === 'TEAM' || audience === 'CLIENT_TEAM') {
    ids.push(c.assignedEmployeeId, c.supervisorManagerId, ...c.assignedEmployees.map((a) => a.employeeId));
  }
  return [...new Set(ids.filter((id) => id && id !== creatorId))] as string[];
}

async function fanOutShares(origin: any, audience: string) {
  if (!origin.relatedCaseId || audience === 'JUST_ME') return;
  const participants = await resolveShareParticipants(origin.relatedCaseId, audience, origin.ownerUserId);
  for (const ownerUserId of participants) {
    await prisma.calendarEvent.upsert({
      where: { sourceType_sourceId_ownerUserId: { sourceType: 'MANUAL_SHARE', sourceId: origin.id, ownerUserId } },
      create: {
        ownerUserId, title: origin.title, description: origin.description, kind: 'MANUAL',
        status: 'UPCOMING', priority: origin.priority, startAt: origin.startAt, allDay: origin.allDay,
        relatedCaseId: origin.relatedCaseId, sourceType: 'MANUAL_SHARE', sourceId: origin.id,
        reminderMinutesBefore: origin.reminderMinutesBefore, reminderAt: origin.reminderAt,
      },
      update: {
        title: origin.title, description: origin.description, priority: origin.priority,
        startAt: origin.startAt, allDay: origin.allDay, relatedCaseId: origin.relatedCaseId,
        reminderMinutesBefore: origin.reminderMinutesBefore, reminderAt: origin.reminderAt,
        ...(origin.reminderAt && origin.reminderAt > new Date() ? { reminderSentAt: null } : {}),
      },
    });
    // Immediate create-time confirmation to each participant (portal + email).
    const recipient = await prisma.user.findUnique({ where: { id: ownerUserId }, select: { role: true } });
    await emitNotification({
      userId: ownerUserId,
      type: 'APPROVAL_NEEDED',
      title: 'Reminder set for you',
      description: `Your legal team set a reminder: "${origin.title}" on ${fmtDate(origin.startAt)}.`,
      priority: 'NORMAL',
      relatedEntityType: 'CASE',
      relatedEntityId: origin.relatedCaseId,
      actionUrl: actionUrlFor(origin, recipient?.role || 'CLIENT'),
    });
  }
}

export async function createManualEvent(userId: string, input: CreateManualInput) {
  const reminderAt = computeReminderAt(input.startAt, input.reminderMinutesBefore);
  const event = await prisma.calendarEvent.create({
    data: {
      ownerUserId: userId,
      title: input.title,
      description: input.description || null,
      kind: 'MANUAL',
      status: 'UPCOMING',
      priority: (input.priority || 'MEDIUM') as any,
      startAt: input.startAt,
      allDay: input.allDay ?? false,
      relatedCaseId: input.relatedCaseId || null,
      reminderMinutesBefore: input.reminderMinutesBefore ?? null,
      reminderAt,
    },
  });
  if (input.audience && input.audience !== 'JUST_ME') {
    await fanOutShares(event, input.audience);
  }
  return event;
}

/** Manual/meeting events owned by the user and not a shared copy are editable. */
async function assertEditable(userId: string, id: string) {
  const e = await prisma.calendarEvent.findUnique({ where: { id } });
  if (!e || e.ownerUserId !== userId) { const err: any = new Error('Calendar event not found'); err.status = 404; throw err; }
  if (!MANUAL_KINDS.includes(e.kind) || e.sourceType) {
    const err: any = new Error('This event is read-only'); err.status = 403; throw err;
  }
  return e;
}

export async function updateManualEvent(userId: string, id: string, input: Partial<CreateManualInput>) {
  const existing = await assertEditable(userId, id);
  const startAt = input.startAt ?? existing.startAt;
  const minutes = input.reminderMinutesBefore !== undefined ? input.reminderMinutesBefore : existing.reminderMinutesBefore;
  const reminderAt = computeReminderAt(startAt, minutes);
  const reArm = reminderAt != null && reminderAt > new Date() && reminderAt.getTime() !== existing.reminderAt?.getTime();
  const updated = await prisma.calendarEvent.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priority !== undefined ? { priority: input.priority as any } : {}),
      ...(input.startAt !== undefined ? { startAt } : {}),
      ...(input.allDay !== undefined ? { allDay: input.allDay } : {}),
      ...(input.relatedCaseId !== undefined ? { relatedCaseId: input.relatedCaseId } : {}),
      reminderMinutesBefore: minutes,
      reminderAt,
      ...(reArm ? { reminderSentAt: null } : {}),
    },
  });
  // Re-sync shared copies from the (updated) origin.
  if (input.audience !== undefined || updated.relatedCaseId) {
    await prisma.calendarEvent.deleteMany({ where: { sourceType: 'MANUAL_SHARE', sourceId: id } });
    if (input.audience && input.audience !== 'JUST_ME') await fanOutShares(updated, input.audience);
  }
  return updated;
}

export async function deleteManualEvent(userId: string, id: string) {
  await assertEditable(userId, id);
  await prisma.calendarEvent.deleteMany({ where: { sourceType: 'MANUAL_SHARE', sourceId: id } });
  await prisma.calendarEvent.delete({ where: { id } });
}

export async function setEventCompletion(userId: string, id: string, completed: boolean) {
  await assertEditable(userId, id);
  return prisma.calendarEvent.update({
    where: { id },
    data: { status: completed ? 'COMPLETED' : 'UPCOMING' },
  });
}

// ---------- reminder dispatch (called by the cron) ----------

/**
 * Fire due reminders exactly once. Per-row atomic claim (update guarded by
 * reminderSentAt IS NULL) so overlapping cron runs never double-send.
 */
export async function dispatchDueReminders(now = new Date()): Promise<number> {
  const due = await prisma.calendarEvent.findMany({
    where: { reminderAt: { lte: now }, reminderSentAt: null, status: 'UPCOMING' },
    include: { owner: { select: { role: true } } },
    take: 500,
  });
  let sent = 0;
  for (const e of due) {
    // Atomic claim: only the run that flips reminderSentAt from NULL proceeds.
    const claim = await prisma.calendarEvent.updateMany({
      where: { id: e.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (claim.count !== 1) continue;
    try {
      await emitNotification({
        userId: e.ownerUserId,
        type: 'DEADLINE',
        title: `Reminder: ${e.title}`,
        description: e.description || `${e.title} — ${fmtDate(e.startAt)}.`,
        priority: e.priority === 'HIGH' ? 'HIGH' : 'NORMAL',
        relatedEntityType: e.relatedCaseId ? 'CASE' : undefined,
        relatedEntityId: e.relatedCaseId || undefined,
        actionUrl: actionUrlFor(e, (e as any).owner?.role || 'EMPLOYEE'),
      });
      sent++;
    } catch (err: any) {
      // Roll back the claim so it retries next run.
      await prisma.calendarEvent.update({ where: { id: e.id }, data: { reminderSentAt: null } }).catch(() => {});
      console.error('[calendarReminders] send failed:', err?.message);
    }
  }
  return sent;
}
