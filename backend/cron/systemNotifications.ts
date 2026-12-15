import cron from 'node-cron';
import { syncAdminSystemNotificationsForAllAdmins } from '../services/notificationService';

// ============================================================================
// Cron Job - System Notifications
// ============================================================================
// Runs every 15 minutes
// Generates DB-backed admin notifications for:
// - Upcoming task deadlines
// - Overdue tasks
// - Task assignments
// - Case status updates
// - Meeting reminders
// - Call follow-ups

export function startSystemNotificationsCron() {
  cron.schedule('*/15 * * * *', async () => {
    try {
      console.log(`[${new Date().toISOString()}] Starting system notifications job...`);

      const result = await syncAdminSystemNotificationsForAllAdmins();

      if (result.created > 0) {
        console.log(
          `[${new Date().toISOString()}] ✅ Created ${result.created} notifications for ${result.adminsProcessed} admin(s)`
        );
      } else {
        console.log(
          `[${new Date().toISOString()}] ℹ️  No new system notifications generated`
        );
      }
    } catch (error) {
      console.error(
        `[${new Date().toISOString()}] ❌ Error in system notifications cron:`,
        error
      );
    }
  });

  console.log('✅ System notifications cron job started (runs every 15 minutes)');
}

export default {
  startSystemNotificationsCron,
};
