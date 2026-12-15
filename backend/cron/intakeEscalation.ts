import cron from 'node-cron';
import * as intakeService from '../services/intakeService';

// ============================================================================
// Cron Job - Intake Escalation
// ============================================================================
// Runs every 15 minutes
// Escalates intakes to admin if they exceed review deadline
// Sets status to ESCALATED_TO_ADMIN
// Removes from manager queue (assignedToManagerId = null)

/**
 * Start the intake escalation cron job
 * Runs: Every 15 minutes
 * Task: Auto-escalate overdue intakes to admin
 */
export function startIntakeEscalationCron() {
  // Run every 15 minutes
  cron.schedule('*/15 * * * *', async () => {
    try {
      console.log(`[${new Date().toISOString()}] Starting intake escalation job...`);

      const result = await intakeService.escalateOverdueIntakesToAdmin();

      if (result.count > 0) {
        console.log(
          `[${new Date().toISOString()}] ✅ Escalated ${result.count} overdue intakes to admin`
        );
      } else {
        console.log(
          `[${new Date().toISOString()}] ℹ️  No overdue intakes to escalate`
        );
      }
    } catch (error) {
      console.error(
        `[${new Date().toISOString()}] ❌ Error in intake escalation cron:`,
        error
      );
    }
  });

  console.log('✅ Intake escalation cron job started (runs every 15 minutes)');
}

/**
 * Alternative: Run escalation manually (for testing)
 */
export async function runIntakeEscalationManually() {
  console.log('Running manual intake escalation...');
  const result = await intakeService.escalateOverdueIntakesToAdmin();
  console.log(`Escalated ${result.count} intakes`);
  return result;
}

export default {
  startIntakeEscalationCron,
  runIntakeEscalationManually,
};
