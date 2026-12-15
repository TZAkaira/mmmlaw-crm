import { tr } from '@/shared/copy';
import React, { useEffect } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';

/**
 * RootIndex Component
 * 
 * Handles the root route (/) and redirects users based on authentication status and role:
 * - If authenticated: Redirect to role-appropriate dashboard
 *   - ADMIN → admin dashboard
 *   - CLIENT → /portal (client dashboard)
 *   - MANAGER → /manager/dashboard
 *   - EMPLOYEE → /workspace/dashboard
 * - If not authenticated: Redirect to login page (/user-login)
 */
export const RootIndex = () => {
  const { user, token, isLoading } = useAuth();

  // While loading auth state, show nothing (ProtectedRoute shows a loading spinner)
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0F3B2E] to-[#1a4f3a]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-[#C6A85E]/30 border-top-[#C6A85E] rounded-full animate-spin mx-auto mb-4" />
          <p className="text-[#C6A85E] font-medium">{tr('Loading...', 'جارٍ التحميل...')}</p>
        </div>
      </div>
    );
  }

  // If user is not authenticated, redirect to login
  if (!token || !user) {
    return <Navigate to="/user-login" replace />;
  }

  // If user is authenticated, redirect based on role
  switch (user.role) {
    case 'ADMIN':
      return <Navigate to="/dashboard" replace />;
    case 'CLIENT':
      return <Navigate to="/portal" replace />;
    case 'MANAGER':
      return <Navigate to="/manager/dashboard" replace />;
    case 'EMPLOYEE':
      return <Navigate to="/workspace/dashboard" replace />;
    default:
      return <Navigate to="/user-login" replace />;
  }
};
