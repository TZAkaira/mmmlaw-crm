import { NotificationType } from '@prisma/client';

/**
 * Notification categories are a PRESENTATION dimension derived purely from the
 * NotificationType (the business event) at read-time — no DB column, no regex on
 * UI text. This keeps categorization stable across translations.
 *
 * COMPLETED has no distinct NotificationType today (fulfilled/approved events use
 * CASE_UPDATE and therefore read as INFORMATION). The value is kept for the UI
 * palette; lighting it up would require a dedicated type/column (out of scope).
 */
export type NotificationCategory =
  | 'ACTION_REQUIRED'
  | 'INFORMATION'
  | 'COMPLETED'
  | 'WARNING';

const CATEGORY_BY_TYPE: Record<NotificationType, NotificationCategory> = {
  // Needs the recipient to do something.
  APPROVAL_NEEDED: 'ACTION_REQUIRED',
  TASK_ASSIGNMENT: 'ACTION_REQUIRED',
  // Needs attention.
  OVERDUE: 'WARNING',
  DEADLINE: 'WARNING',
  // Something happened (no action required).
  CASE_UPDATE: 'INFORMATION',
  MENTION: 'INFORMATION',
  MEETING: 'INFORMATION',
  CALL_FOLLOWUP: 'INFORMATION',
  SYSTEM_ALERT: 'INFORMATION',
  INVOICE_DUE: 'INFORMATION',
};

export function notificationCategory(type: NotificationType): NotificationCategory {
  return CATEGORY_BY_TYPE[type] ?? 'INFORMATION';
}

/** Categories important enough to also send an email for. */
export function categoryWarrantsEmail(category: NotificationCategory): boolean {
  return category === 'ACTION_REQUIRED' || category === 'WARNING';
}

/**
 * Compose a notification message from parts — deliberately minimal (not a grammar
 * engine) so phrasing is consistent and translation stays trivial. The object/
 * target is quoted when present:  Ahmed uploaded "Passport.pdf".
 */
export function createNotificationMessage(input: {
  actor?: string;
  action: string;
  target?: string;
}): string {
  const parts: string[] = [];
  if (input.actor) parts.push(input.actor);
  parts.push(input.action);
  if (input.target) parts.push(`"${input.target}"`);
  return parts.join(' ');
}
