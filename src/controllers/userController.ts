/**
 * User Controller
 * 
 * React Query hooks for user operations.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { get, post, put, del } from '@/services/infrastructure/http/client';
import type { User, Manager, Employee, Client } from '@/models';

/**
 * Get users list with filters
 */
export function useUsersList(filters?: Record<string, any>) {
  return useQuery({
    queryKey: queryKeys.users.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      return get<User[]>(`/users?${params}`);
    },
  });
}

/**
 * Get user by ID
 */
export function useUserDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.users.detail(id),
    queryFn: () => get<User>(`/users/${id}`),
    enabled: !!id,
  });
}

/**
 * Get employees list
 */
export function useEmployeesList(filters?: { departmentId?: string; managerId?: string }) {
  return useQuery({
    queryKey: queryKeys.employees.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      return get<Employee[]>(`/employees?${params}`);
    },
  });
}

/**
 * Get employee by ID
 */
export function useEmployeeDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.employees.detail(id),
    queryFn: () => get<Employee>(`/employees/${id}`),
    enabled: !!id,
  });
}

/**
 * Get managers list
 */
export function useManagersList() {
  return useQuery({
    queryKey: queryKeys.managers.list(),
    queryFn: () => get<Manager[]>('/managers'),
  });
}

/**
 * Get manager by ID
 */
export function useManagerDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.managers.detail(id),
    queryFn: () => get<Manager>(`/managers/${id}`),
    enabled: !!id,
  });
}

/**
 * Get clients list
 */
export function useClientsList(filters?: Record<string, any>) {
  return useQuery({
    queryKey: queryKeys.clients.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      return get<Client[]>(`/clients?${params}`);
    },
  });
}

/**
 * Get client by ID
 */
export function useClientDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.clients.detail(id),
    queryFn: () => get<Client>(`/clients/${id}`),
    enabled: !!id,
  });
}

/**
 * Create user mutation
 */
export function useCreateUserMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: Partial<User>) => post<User>('/users', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
  });
}

/**
 * Update user mutation
 */
export function useUpdateUserMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: Partial<User>) => put<User>(`/users/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
  });
}

/**
 * Delete user mutation
 */
export function useDeleteUserMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => del<void>(`/users/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
  });
}
