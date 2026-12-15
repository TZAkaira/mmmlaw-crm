import { RouteObject } from 'react-router';
import React from 'react';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { ManagerIntakeQueue } from '../../views/manager/ManagerIntakeQueue';
import { CalendarBoard } from '../../views/common/calendar/CalendarBoard';

const ManagerCalendar = () => <CalendarBoard role="MANAGER" />;

// Manager views - coming in Phase 3
// Lazy load manager components to implement incrementally
const ManagerLayout = React.lazy(() => 
  import('../../views/manager-management/ManagerLayout').then(m => ({ default: m.ManagerLayout }))
);
const ManagerDashboard = React.lazy(() => 
  import('../../views/manager-management/ManagerDashboard').then(m => ({ default: m.ManagerDashboard }))
);
const TeamManagement = React.lazy(() => 
  import('../../views/manager-management/TeamManagement').then(m => ({ default: m.TeamManagement }))
);
const EmployeePerformance = React.lazy(() => 
  import('../../views/manager-management/EmployeePerformance').then(m => ({ default: m.EmployeePerformance }))
);
const AssignTasks = React.lazy(() => 
  import('../../views/manager-management/AssignTasks').then(m => ({ default: m.AssignTasks }))
);
const ManagerCases = React.lazy(() =>
  import('../../views/manager-management/ManagerCases').then(m => ({ default: m.ManagerCases }))
);
const ManagerCaseDetail = React.lazy(() =>
  import('../../views/manager-management/ManagerCaseDetail').then(m => ({ default: m.ManagerCaseDetail }))
);
const POATracker = React.lazy(() =>
  import('../../views/manager-management/POATracker').then(m => ({ default: m.POATracker }))
);
const ManagerMessages = React.lazy(() =>
  import('../../views/manager-management/ManagerMessages').then(m => ({ default: m.ManagerMessages }))
);
const ManagerInvoices = React.lazy(() =>
  import('../../views/manager-management/ManagerInvoices').then(m => ({ default: m.ManagerInvoices }))
);
const PerformanceReports = React.lazy(() => 
  import('../../views/manager-management/PerformanceReports').then(m => ({ default: m.PerformanceReports }))
);
const AllTeamTasks = React.lazy(() => 
  import('../../views/manager-management/AllTeamTasks').then(m => ({ default: m.AllTeamTasks }))
);
const Profile = React.lazy(() => 
  import('../../views/employee-management/Profile').then(m => ({ default: m.Profile }))
);

// Wrapper component to protect manager workspace routes - requires MANAGER role
const ProtectedManagerLayout = () => {
  return (
    <ProtectedRoute requiredRole="MANAGER">
      <ManagerLayout />
    </ProtectedRoute>
  );
};

/**
 * Manager Workspace Routes
 * 
 * Accessible only to MANAGER role users
 * Manager dashboard at /manager/dashboard
 * Team management at /manager/team
 */
export const managerWorkspaceRoutes: RouteObject[] = [
  {
    path: 'manager',
    Component: ProtectedManagerLayout,
    children: [
      // Dashboard - Team overview
      { index: true, Component: ManagerDashboard },
      { path: 'dashboard', Component: ManagerDashboard },
      
      // Intakes queue
      { path: 'intakes', Component: ManagerIntakeQueue },

      // Cases workspace
      { path: 'cases', Component: ManagerCases },
      { path: 'cases/:id', Component: ManagerCaseDetail },
      { path: 'poa-tracker', Component: () => <POATracker role="MANAGER" /> },
      { path: 'calendar', Component: ManagerCalendar },
      { path: 'messages', Component: ManagerMessages },
      { path: 'invoices', Component: ManagerInvoices },
      
      // Team management
      { path: 'team', Component: TeamManagement },
      { path: 'team/:id', Component: EmployeePerformance },
      { path: 'team/:id/assign', Component: AssignTasks },
      
      // Reports & Analytics
      { path: 'reports', Component: PerformanceReports },
      
      // Tasks management
      { path: 'tasks', Component: AllTeamTasks },
      { path: 'tasks/new', Component: AssignTasks },
      
      // Profile (shared)
      { path: 'profile', Component: Profile },
    ],
  },
];
