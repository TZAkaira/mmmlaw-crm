import cron from 'node-cron';
import { dispatchDueReminders } from '../services/calendarService';

// ============================================================================
// Cron Job - Calendar Reminders (Epic 5)
// ============================================================================
// The SINGLE scheduled-reminder engine. Every 15 minutes it scans
// CalendarEvent.reminderAt (nothing else) and fires each due reminder exactly
// once via emitNotification() — in-app + email through the existing path.
// Replaces the old systemNotifications source-scanner. Immediate business-event
// notifications remain untouched and are emitted inline by the business code.

export function startCalendarReminderCron() {
  cron.schedule('*/15 * * * *', async () => {
    try {
      const sent = await dispatchDueReminders();
      if (sent > 0) {
        console.log(`[${new Date().toISOString()}] ✅ Sent ${sent} calendar reminder(s)`);
      }
    } catch (error) {
      console.error(`[${new Date().toISOString()}] ❌ Error in calendar reminders cron:`, error);
    }
  });

  console.log('✅ Calendar reminders cron job started (runs every 15 minutes)');
}

export default { startCalendarReminderCron };
