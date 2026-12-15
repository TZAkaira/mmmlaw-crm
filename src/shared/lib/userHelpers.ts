import { tr } from '@/shared/copy';
/**
 * User-related utility functions
 */

/**
 * Maps user role enum to readable display name
 */
export const getRoleDisplayName = (role: string): string => {
  const roleMap: Record<string, string> = {
    ADMIN: tr('System Administrator', 'مدير النظام'),
    MANAGER: tr('Manager', 'مدير'),
    EMPLOYEE: tr('Employee', 'موظف'),
    CLIENT: tr('Client', 'عميل'),
  };
  return roleMap[role] || role;
};

/**
 * Generates 1-2 letter initials from full name
 */
export const getInitials = (fullName: string): string => {
  if (!fullName) return '?';
  
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0) return '?';
  
  // Get first letter of first name and first letter of last name (if exists)
  const initials = parts.length === 1 
    ? parts[0][0] 
    : `${parts[0][0]}${parts[parts.length - 1][0]}`;
  
  return initials.toUpperCase();
};
