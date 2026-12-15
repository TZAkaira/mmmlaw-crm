import { RouteObject } from 'react-router';
import { MainLayout } from '../layouts/MainLayout';
import { Dashboard } from '../../views/dashboard/Dashboard';
import { EmployeesPage } from '../../views/employee-management/Employees';
import { EmployeeDetailPage } from '../../views/employee-management/EmployeeDetail';
import { TaskManagementPage } from '../../views/task-management/TaskManagement';
// import { AttendancePage } from '../../views/employee-management/Attendance';
import { ProductivityPage } from '../../views/employee-management/Productivity';
import { NotificationsPage } from '../../views/dashboard/Notifications';
import { SettingsPage } from '../../views/common/Settings';

export const internalAdminRoutes: RouteObject[] = [
  {
    path: '/',
    Component: MainLayout,
    children: [
      { index: true, Component: Dashboard },
      { path: 'employees', Component: EmployeesPage },
      { path: 'employees/:id', Component: EmployeeDetailPage },
      { path: 'tasks', Component: TaskManagementPage },
      // Attendance is temporarily hidden from frontend.
      // { path: 'attendance', Component: AttendancePage },
      { path: 'productivity', Component: ProductivityPage },
      { path: 'notifications', Component: NotificationsPage },
      { path: 'settings', Component: SettingsPage },
    ],
  },
];
