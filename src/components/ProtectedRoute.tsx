import { tr } from '@/shared/copy';
import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: string;
}

/**
 * ProtectedRoute component that:
 * 1. Checks if user is authenticated
 * 2. Verifies token is still valid
 * 3. Optionally checks for specific role
 * 4. Redirects to login if not authenticated
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRole }) => {
  const { user, token, isLoading, checkTokenValidity } = useAuth();
  const location = useLocation();
  const [isValidating, setIsValidating] = useState(true);
  const [isValid, setIsValid] = useState(false);

  useEffect(() => {
    const validateAccess = async () => {
      setIsValidating(true);

      // Check if token exists
      if (!token || !user) {
        setIsValid(false);
        setIsValidating(false);
        return;
      }

      // Verify token with backend
      const isTokenValid = await checkTokenValidity();
      if (!isTokenValid) {
        setIsValid(false);
        setIsValidating(false);
        return;
      }

      // Check if specific role is required
      if (requiredRole && user.role !== requiredRole) {
        setIsValid(false);
        setIsValidating(false);
        return;
      }

      setIsValid(true);
      setIsValidating(false);
    };

    if (!isLoading) {
      validateAccess();
    }
  }, [token, user, isLoading, requiredRole, checkTokenValidity]);

  if (isLoading || isValidating) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0F3B2E] to-[#1a4f3a]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-[#C6A85E]/30 border-top-[#C6A85E] rounded-full animate-spin mx-auto mb-4" />
          <p className="text-[#C6A85E] font-medium">{tr('Verifying access...', 'جارٍ التحقق من الصلاحيات...')}</p>
        </div>
      </div>
    );
  }

  if (!isValid) {
    return <Navigate to="/user-login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
