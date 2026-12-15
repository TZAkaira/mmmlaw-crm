// ============================================================================
// Central reminder policy (Epic 5) — the ONE place reminder timing is defined.
// ============================================================================
// Keyed by a policy string (not the DB `kind`) so invoice vs. intake — both
// stored as kind DEADLINE — can differ. syncFrom<Source>() picks the policy key;
// changing lead times is a one-file edit.

export type ReminderPolicy =
  | 'TASK'
  | 'COURT_HEARING'
  | 'CASE_DEADLINE'
  | 'DOC_REQUEST'
  | 'POA_EXPIRY'
  | 'POA_TO_SIGN'
  | 'INVOICE'
  | 'INTAKE_SLA';

const MIN = 1;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const DEFAULT_REMINDER_MINUTES: Record<ReminderPolicy, number> = {
  COURT_HEARING: 1 * DAY,
  CASE_DEADLINE: 7 * DAY,
  TASK: 2 * DAY,
  DOC_REQUEST: 1 * DAY,
  POA_EXPIRY: 7 * DAY,
  POA_TO_SIGN: 2 * DAY, // measured after "sent" (see syncFromPOA)
  INVOICE: 3 * DAY,
  INTAKE_SLA: 2 * HOUR, // intake SLAs are hours, not days
};

export function defaultReminderMinutes(policy: ReminderPolicy): number {
  return DEFAULT_REMINDER_MINUTES[policy];
}

/**
 * Compute reminderAt from a start time and a minutes-before offset.
 * null minutes → no reminder. "Same day" callers pass the minutes that resolve
 * to 8am on the event day (handled by the caller when it builds the offset).
 */
export function computeReminderAt(startAt: Date, minutesBefore: number | null | undefined): Date | null {
  if (minutesBefore == null) return null;
  return new Date(startAt.getTime() - minutesBefore * 60 * 1000);
}
