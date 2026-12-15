import { RouteObject } from 'react-router';
import React from 'react';
import { MainLayout } from '../layouts/MainLayout';
import { Dashboard } from '../../views/dashboard/Dashboard';
import { AdminPanel } from '../../views/admin/AdminPanel';
import { ManagersPage } from '../../views/manager-management/Managers';
import { ManagerDetailPage } from '../../views/manager-management/ManagerDetail';
import { EmployeesPage } from '../../views/employee-management/Employees';
import { EmployeeDetailPage } from '../../views/employee-management/EmployeeDetail';
import { CasesPage } from '../../views/case-management/Cases';
import { CaseDetailPage } from '../../views/case-management/CaseDetail';
import { CalendarBoard } from '../../views/common/calendar/CalendarBoard';
import { POATracker } from '../../views/manager-management/POATracker';
import { TaskManagementPage } from '../../views/task-management/TaskManagement';
// import { AttendancePage } from '../../views/employee-management/Attendance';
import { ProductivityPage } from '../../views/employee-management/Productivity';
import { NotificationsPage } from '../../views/dashboard/Notifications';
import { AdminInvoices } from '../../views/dashboard/AdminInvoices';
import { AdminMessages } from '../../views/dashboard/AdminMessages';
import { SystemLogsPage } from '../../views/common/SystemLogs';
import { SettingsPage } from '../../views/common/Settings';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { AdminIntakeManagement } from '../../views/admin/AdminIntakeManagement';

// Wrapper component to protect admin routes
const ProtectedAdminPanel = () => (
  <ProtectedRoute requiredRole="ADMIN">
    <AdminPanel />
  </ProtectedRoute>
);

// Wrapper component to protect admin dashboard - requires ADMIN role
const ProtectedMainLayout = () => (
  <ProtectedRoute requiredRole="ADMIN">
    <MainLayout />
  </ProtectedRoute>
);

export const superAdminRoutes: RouteObject[] = [
  {
    path: 'admin-panel',
    Component: ProtectedAdminPanel,
  },
  {
    path: 'dashboard',
    Component: ProtectedMainLayout,
    children: [
      { index: true, Component: Dashboard },
      { path: 'intakes', Component: AdminIntakeManagement },
      { path: 'managers', Component: ManagersPage },
      { path: 'managers/:id', Component: ManagerDetailPage },
      { path: 'employees', Component: EmployeesPage },
      { path: 'employees/:id', Component: EmployeeDetailPage },
      { path: 'cases', Component: CasesPage },
      { path: 'cases/:id', Component: CaseDetailPage },
      { path: 'poa-tracker', Component: () => <POATracker role="ADMIN" /> },
      { path: 'calendar', Component: () => <CalendarBoard role="ADMIN" /> },
      { path: 'invoices', Component: AdminInvoices },
      { path: 'messages', Component: AdminMessages },
      { path: 'tasks', Component: TaskManagementPage },
      // Attendance is temporarily hidden from frontend.
      // { path: 'attendance', Component: AttendancePage },
      { path: 'productivity', Component: ProductivityPage },
      { path: 'notifications', Component: NotificationsPage },
      { path: 'system-logs', Component: SystemLogsPage },
      { path: 'settings', Component: SettingsPage },
    ],
  },
];
