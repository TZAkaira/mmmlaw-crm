import { RouteObject } from 'react-router';
import { Login } from '../../views/employee-management/Login';
import { Layout } from '../../views/employee-management/Layout';
import { Dashboard } from '../../views/employee-management/Dashboard';
import { MyTasks } from '../../views/employee-management/MyTasks';
import { TaskDetail } from '../../views/employee-management/TaskDetail';
import { WorkspaceCases } from '../../views/employee-management/WorkspaceCases';
import { WorkspaceCaseDetail } from '../../views/employee-management/WorkspaceCaseDetail';
import { WorkspaceMessages } from '../../views/employee-management/WorkspaceMessages';
import { CalendarView } from '../../views/employee-management/CalendarView';
import { Profile } from '../../views/employee-management/Profile';
import { NotFound } from '../../views/employee-management/NotFound';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import React from 'react';

// Wrapper component to protect workspace routes - requires EMPLOYEE role only
// Managers use /manager/* routes instead
const ProtectedLayout = () => {
  return (
    <ProtectedRoute requiredRole="EMPLOYEE">
      <Layout />
    </ProtectedRoute>
  );
};

export const employeeWorkspaceRoutes: RouteObject[] = [
  {
    path: 'workspace/login',
    Component: Login,
  },
  {
    path: 'workspace',
    Component: ProtectedLayout,
    children: [
      { index: true, Component: Dashboard },
      { path: 'dashboard', Component: Dashboard },
      { path: 'tasks', Component: MyTasks },
      { path: 'task/:id', Component: TaskDetail },
      { path: 'cases', Component: WorkspaceCases },
      { path: 'cases/:id', Component: WorkspaceCaseDetail },
      { path: 'messages', Component: WorkspaceMessages },
      { path: 'calendar', Component: CalendarView },
      { path: 'profile', Component: Profile },
      { path: '*', Component: NotFound },
    ],
  },
];
