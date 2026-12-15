import { CalendarBoard } from '@/views/common/calendar/CalendarBoard';

// The employee scheduling hub (Epic 5): manual events + auto CRM events + reminders.
export function CalendarView() {
  return <CalendarBoard role="EMPLOYEE" />;
}

export default CalendarView;
