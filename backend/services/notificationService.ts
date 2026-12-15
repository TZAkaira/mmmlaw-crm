import {
  NotificationPriority,
  NotificationType,
  ResourceType,
  TaskCategory,
  TaskStatus,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { sendUrgentNotificationEmail } from './emailService';
import { notificationCategory, categoryWarrantsEmail } from '../lib/notificationCategory';

const APP_BASE_URL = (process.env.APP_BASE_URL || '').replace(/\/+$/, '');

/**
 * Fire-and-forget email for attention-worthy notifications. Never awaited by the
 * business path and never throws — a mail failure must not affect the in-app
 * notification or the underlying action.
 */
/**
 * BUG-4 fix: honor each recipient's email preference. A user who turned email
 * notifications off in Settings (`settings.emailNotifications === false`) is skipped.
 * Missing settings = opt-in (default true), preserving behavior for users who never
 * touched Settings. Pure + exported so it's unit-testable without SMTP.
 */
export function selectEmailableRecipients<
  T extends { email: string | null; settings: { emailNotifications: boolean } | null }
>(users: T[]): T[] {
  return users.filter((u) => !!u.email && u.settings?.emailNotifications !== false);
}

function dispatchNotificationEmails(input: {
  userIds: string[];
  title: string;
  description: string;
  actionUrl?: string;
}): void {
  void (async () => {
    try {
      const allUsers = await prisma.user.findMany({
        where: { id: { in: input.userIds } },
        select: { email: true, fullName: true, settings: { select: { emailNotifications: true } } },
      });
      // BUG-4: only email recipients who haven't disabled email notifications.
      const users = selectEmailableRecipients(allUsers);
      const link = input.actionUrl
        ? `${APP_BASE_URL}${input.actionUrl.startsWith('/') ? '' : '/'}${input.actionUrl}`
        : null;
      await Promise.all(
        users
          .filter((u) => !!u.email)
          .map((u) =>
            sendUrgentNotificationEmail({
              to: u.email,
              userName: u.fullName || 'User',
              title: input.title,
              description: input.description,
              actionUrl: link,
            }).catch((e) => console.error('[emitNotification] email failed:', e?.message))
          )
      );
    } catch (e: any) {
      console.error('[emitNotification] email dispatch failed:', e?.message);
    }
  })();
}

/**
 * Single source of truth for emitting event-driven notifications (plan F4 / §0.1).
 * Best-effort: a notification failure must never break the underlying business
 * action, so errors are logged and swallowed (same philosophy as logDocumentActionSafe).
 */
export async function emitNotification(input: {
  userId: string | Array<string | null | undefined>;
  type: NotificationType;
  title: string;
  description: string;
  priority?: NotificationPriority;
  relatedEntityType?: ResourceType;
  relatedEntityId?: string;
  actionUrl?: string;
}): Promise<void> {
  try {
    const ids = (Array.isArray(input.userId) ? input.userId : [input.userId]).filter(
      (id): id is string => typeof id === 'string' && id.length > 0
    );
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return;

    await prisma.notification.createMany({
      data: uniqueIds.map((userId) => ({
        userId,
        type: input.type,
        title: input.title,
        description: input.description,
        priority: input.priority ?? 'NORMAL',
        relatedEntityType: input.relatedEntityType ?? null,
        relatedEntityId: input.relatedEntityId ?? null,
        actionUrl: input.actionUrl ?? null,
      })),
    });

    // Attention-worthy categories also get an email — fire-and-forget so the
    // notification save (and the business action) never wait on mail.
    if (categoryWarrantsEmail(notificationCategory(input.type))) {
      dispatchNotificationEmails({
        userIds: uniqueIds,
        title: input.title,
        description: input.description,
        actionUrl: input.actionUrl,
      });
    }
  } catch (err: any) {
    console.error('[emitNotification] failed:', err?.message);
  }
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const UPCOMING_DEADLINE_WINDOW_DAYS = 3;
const MEETING_WINDOW_DAYS = 2;
const OVERDUE_LOOKBACK_DAYS = 30;
const TASK_ASSIGNED_LOOKBACK_DAYS = 7;
const CASE_UPDATE_LOOKBACK_DAYS = 14;
const EXISTING_LOOKBACK_DAYS = 45;

interface NotificationCandidate {
  type: NotificationType;
  title: string;
  description: string;
  relatedEntityType: ResourceType;
  relatedEntityId: string;
  actionUrl: string;
  priority: NotificationPriority;
  timestamp: Date;
  dedupeKey: string;
}

const ACTIVE_TASK_STATUSES: TaskStatus[] = [
  'PENDING',
  'IN_PROGRESS',
  'DELAYED',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function getBooleanPreference(
  value: unknown,
  key: string,
  defaultValue: boolean
): boolean {
  if (!isRecord(value)) return defaultValue;
  const selected = value[key];
  return typeof selected === 'boolean' ? selected : defaultValue;
}

function canSendUrgentEmails(admin: {
  settings: {
    emailNotifications: boolean;
    notificationPreferences: unknown;
  } | null;
}) {
  if (!admin.settings?.emailNotifications) {
    return false;
  }

  // Reuse the urgent alerts toggle for email until SMS delivery is implemented.
  return getBooleanPreference(
    admin.settings.notificationPreferences,
    'sms_urgent',
    true
  );
}

function titleCaseStatus(status?: string | null) {
  if (!status) return 'Updated';

  return status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatDueIn(days: number) {
  if (days <= 0) return 'today';
  if (days === 1) return 'in 1 day';
  return `in ${days} days`;
}

function formatOverdueBy(days: number) {
  if (days <= 1) return '1 day overdue';
  return `${days} days overdue`;
}

function buildDedupeKey(type: NotificationType, relatedEntityId: string) {
  return `${type}:${relatedEntityId}`;
}

function buildExistingDedupeKey(notification: {
  type: NotificationType;
  relatedEntityId: string | null;
}) {
  return buildDedupeKey(notification.type, notification.relatedEntityId || 'none');
}

function addCandidate(
  collection: NotificationCandidate[],
  keys: Set<string>,
  candidate: Omit<NotificationCandidate, 'dedupeKey'>
) {
  const dedupeKey = buildDedupeKey(candidate.type, candidate.relatedEntityId);
  if (keys.has(dedupeKey)) return;

  collection.push({
    ...candidate,
    dedupeKey,
  });
  keys.add(dedupeKey);
}

export async function syncAdminSystemNotifications(userId: string) {
  const admin = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      isActive: true,
      fullName: true,
      email: true,
      settings: {
        select: {
          emailNotifications: true,
          notificationPreferences: true,
        },
      },
    },
  });

  if (!admin || !admin.isActive || admin.role !== 'ADMIN') {
    return { created: 0 };
  }

  const now = new Date();
  const upcomingDeadlineLimit = new Date(
    now.getTime() + UPCOMING_DEADLINE_WINDOW_DAYS * DAY_IN_MS
  );
  const meetingWindowLimit = new Date(
    now.getTime() + MEETING_WINDOW_DAYS * DAY_IN_MS
  );
  const overdueCutoff = new Date(now.getTime() - OVERDUE_LOOKBACK_DAYS * DAY_IN_MS);
  const taskAssignedCutoff = new Date(
    now.getTime() - TASK_ASSIGNED_LOOKBACK_DAYS * DAY_IN_MS
  );
  const caseUpdateCutoff = new Date(
    now.getTime() - CASE_UPDATE_LOOKBACK_DAYS * DAY_IN_MS
  );
  const existingCutoff = new Date(now.getTime() - EXISTING_LOOKBACK_DAYS * DAY_IN_MS);

  const [existingNotifications, tasks, caseEvents] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
        createdAt: {
          gte: existingCutoff,
        },
      },
      select: {
        type: true,
        relatedEntityId: true,
      },
    }),
    prisma.task.findMany({
      where: {
        deletedAt: null,
        OR: [
          {
            deadline: {
              gte: overdueCutoff,
              lte: upcomingDeadlineLimit,
            },
          },
          {
            createdAt: {
              gte: taskAssignedCutoff,
            },
          },
        ],
      },
      select: {
        id: true,
        title: true,
        taskId: true,
        status: true,
        category: true,
        deadline: true,
        createdAt: true,
        assignee: {
          select: {
            user: {
              select: {
                fullName: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 1000,
    }),
    prisma.caseTimeline.findMany({
      where: {
        timestamp: {
          gte: caseUpdateCutoff,
        },
        type: {
          in: ['STATUS_CHANGE', 'UPDATE'],
        },
      },
      select: {
        id: true,
        type: true,
        description: true,
        newStatus: true,
        timestamp: true,
        case: {
          select: {
            id: true,
            caseNumber: true,
          },
        },
      },
      orderBy: {
        timestamp: 'desc',
      },
      take: 500,
    }),
  ]);

  const dedupeKeys = new Set(
    existingNotifications.map((notification) => buildExistingDedupeKey(notification))
  );
  const candidates: NotificationCandidate[] = [];

  for (const task of tasks) {
    const status = task.status as TaskStatus;
    const isActiveTask = ACTIVE_TASK_STATUSES.includes(status);
    const assigneeName = task.assignee?.user?.fullName || 'Unassigned';
    const daysUntilDeadline = Math.ceil(
      (task.deadline.getTime() - now.getTime()) / DAY_IN_MS
    );

    if (isActiveTask && task.deadline >= now && task.deadline <= upcomingDeadlineLimit) {
      addCandidate(candidates, dedupeKeys, {
        type: 'DEADLINE',
        title: 'Upcoming deadline',
        description: `The task "${task.title}" is due ${formatDueIn(daysUntilDeadline)}`,
        relatedEntityType: 'TASK',
        relatedEntityId: task.id,
        actionUrl: '/dashboard/tasks',
        priority: daysUntilDeadline <= 1 ? 'HIGH' : 'NORMAL',
        timestamp: task.createdAt,
      });
    }

    if (isActiveTask && task.deadline < now && task.deadline >= overdueCutoff) {
      const daysOverdue = Math.max(1, Math.ceil((now.getTime() - task.deadline.getTime()) / DAY_IN_MS));

      addCandidate(candidates, dedupeKeys, {
        type: 'OVERDUE',
        title: 'Overdue task',
        description: `The task "${task.title}" is ${formatOverdueBy(daysOverdue)}`,
        relatedEntityType: 'TASK',
        relatedEntityId: task.id,
        actionUrl: '/dashboard/tasks',
        priority: 'HIGH',
        timestamp: task.createdAt,
      });
    }

    if (
      isActiveTask &&
      task.deadline >= now &&
      task.deadline <= meetingWindowLimit &&
      (task.category === TaskCategory.APPOINTMENT || task.category === TaskCategory.MEETING_FOLLOWUP)
    ) {
      addCandidate(candidates, dedupeKeys, {
        type: 'MEETING',
        title: 'Meeting reminder',
        description: `"${task.title}" is scheduled on ${task.deadline.toLocaleString('en-US')}`,
        relatedEntityType: 'TASK',
        relatedEntityId: task.id,
        actionUrl: '/dashboard/tasks',
        priority: 'NORMAL',
        timestamp: task.createdAt,
      });
    }

    if (
      isActiveTask &&
      task.deadline >= now &&
      task.deadline <= meetingWindowLimit &&
      task.category === TaskCategory.CALL_FOLLOWUP
    ) {
      addCandidate(candidates, dedupeKeys, {
        type: 'CALL_FOLLOWUP',
        title: 'Call follow-up',
        description: `Reminder to follow up on "${task.title}"`,
        relatedEntityType: 'TASK',
        relatedEntityId: task.id,
        actionUrl: '/dashboard/tasks',
        priority: 'NORMAL',
        timestamp: task.createdAt,
      });
    }

    if (task.createdAt >= taskAssignedCutoff) {
      addCandidate(candidates, dedupeKeys, {
        type: 'TASK_ASSIGNMENT',
        title: 'Task assigned',
        description: `The task "${task.title}" was assigned to ${assigneeName}`,
        relatedEntityType: 'TASK',
        relatedEntityId: task.id,
        actionUrl: '/dashboard/tasks',
        priority: 'NORMAL',
        timestamp: task.createdAt,
      });
    }
  }

  for (const event of caseEvents) {
    const description = event.newStatus
      ? `Case #${event.case.caseNumber} status was updated to "${titleCaseStatus(event.newStatus)}"`
      : event.description || `Case #${event.case.caseNumber} was updated`;

    addCandidate(candidates, dedupeKeys, {
      type: 'CASE_UPDATE',
      title: 'Case update',
      description,
      relatedEntityType: 'CASE',
      relatedEntityId: event.id,
      actionUrl: `/dashboard/cases/${event.case.id}`,
      priority: 'NORMAL',
      timestamp: event.timestamp,
    });
  }

  if (candidates.length === 0) {
    return { created: 0 };
  }

  await prisma.notification.createMany({
    data: candidates.map((item) => ({
      type: item.type,
      title: item.title,
      description: item.description,
      relatedEntityType: item.relatedEntityType,
      relatedEntityId: item.relatedEntityId,
      actionUrl: item.actionUrl,
      priority: item.priority,
      timestamp: item.timestamp,
      userId,
    })),
  });

  if (canSendUrgentEmails(admin)) {
    const urgentCandidates = candidates.filter(
      (item) => item.priority === 'HIGH'
    );

    for (const candidate of urgentCandidates) {
      await sendUrgentNotificationEmail({
        to: admin.email,
        userName: admin.fullName,
        title: candidate.title,
        description: candidate.description,
        actionUrl: candidate.actionUrl,
      });
    }
  }

  return { created: candidates.length };
}

export async function syncAdminSystemNotificationsForAllAdmins() {
  const admins = await prisma.user.findMany({
    where: {
      role: 'ADMIN',
      isActive: true,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  let totalCreated = 0;

  for (const admin of admins) {
    const result = await syncAdminSystemNotifications(admin.id);
    totalCreated += result.created;
  }

  return {
    adminsProcessed: admins.length,
    created: totalCreated,
  };
}
