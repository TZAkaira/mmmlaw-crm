import { useContext } from 'react';
import { AuthContext, AuthContextType } from '@/contexts/AuthContext';

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

/**
 * Hook to check if user has a specific role
 * @param role The role to check for
 * @returns true if current user has this role
 */
export const useHasRole = (role: string): boolean => {
  const { user } = useAuth();
  return user?.role === role;
};

/**
 * Hook to check if user has any of the specified roles
 * @param roles Array of roles to check
 * @returns true if current user has one of these roles
 */
export const useHasAnyRole = (roles: string[]): boolean => {
  const { user } = useAuth();
  return user ? roles.includes(user.role) : false;
};
