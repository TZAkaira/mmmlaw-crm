/**
 * Auth Controller
 * 
 * React Query hooks for authentication operations.
 * These hooks manage auth state and API calls.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { post } from '@/services/infrastructure/http/client';
import type { LoginCredentials, AuthResponse, AuthUser } from '@/models';

/**
 * Get current authenticated user
 */
export function useAuthMe() {
  return useQuery({
    queryKey: queryKeys.auth.me(),
    queryFn: () => post<AuthUser>('/auth/me'),
    staleTime: Infinity, // User profile seldom changes
    retry: 1,
  });
}

/**
 * Login mutation
 */
export function useLoginMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (credentials: LoginCredentials) =>
      post<AuthResponse>('/auth/login', credentials),
    onSuccess: (data) => {
      // Store token
      if (data.accessToken) {
        localStorage.setItem('accessToken', data.accessToken);
        if (data.refreshToken) {
          localStorage.setItem('refreshToken', data.refreshToken);
        }
      }
      // Invalidate auth queries
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
    onError: (error) => {
      console.error('Login failed:', error);
    },
  });
}

/**
 * Logout mutation
 */
export function useLogoutMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async () => {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
    },
    onSuccess: () => {
      // Clear all auth-related queries
      queryClient.setQueryData(queryKeys.auth.me(), null);
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

/**
 * Refresh token mutation
 */
export function useRefreshTokenMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => post<AuthResponse>('/auth/refresh'),
    onSuccess: (data) => {
      if (data.accessToken) {
        localStorage.setItem('accessToken', data.accessToken);
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}
