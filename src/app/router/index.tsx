import { createBrowserRouter, RouterProvider, Outlet } from 'react-router';
import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { queryClient } from '@/shared/lib/queryClient';
import { authRoutes } from './auth';
import { superAdminRoutes } from './super-admin';
import { clientPortalRoutes } from './client-portal';
import { managerWorkspaceRoutes } from './manager-workspace';
import { employeeWorkspaceRoutes } from './employee-workspace';
import { RootIndex } from './RootIndex';

// Root layout component that provides AuthProvider context
const RootLayout = () => (
  <AuthProvider>
    <Outlet />
  </AuthProvider>
);

// Compose all routes with root layout
const routes = [
  {
    path: '/',
    Component: RootLayout,
    children: [
      // Root index route - handles unauthenticated users and redirects based on role
      { index: true, Component: RootIndex },
      // All other routes
      ...authRoutes,
      ...superAdminRoutes,
      ...managerWorkspaceRoutes,
      ...employeeWorkspaceRoutes,
      ...clientPortalRoutes,
    ],
  },
];

// Create the router
export const router = createBrowserRouter(routes);

export default function Router() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
