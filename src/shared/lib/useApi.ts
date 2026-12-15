/**
 * useApi Hooks Factory
 * 
 * High-level React Query hooks for common API operations.
 * Abstracts away query/mutation setup for cleaner component code.
 */

import { useQuery, useMutation, useQueryClient, UseSuspenseQueryOptions } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { getCaseCollectionPath, getCaseDetailPath } from './caseEndpoints';

// API Client could be imported from packages/api-client
// For now, define a base fetcher
const getApiBaseUrl = (): string => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();

  if (!configured) {
    return '/api';
  }

  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
};

const API_BASE_URL = getApiBaseUrl();

type FetchOptions = {
  headers?: Record<string, string>;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: string;
};

async function fetcher<T>(url: string, options?: FetchOptions): Promise<T> {
  const token = localStorage.getItem('auth_token');
  console.log(`[useApi.fetcher] ${options?.method || 'GET'} ${url}?token=${token ? 'present' : 'missing'}`);
  const response = await fetch(`${API_BASE_URL}${url}`, {
    method: options?.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
    body: options?.body,
  } as RequestInit);

  if (!response.ok) {
    throw new Error(`API Error: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Auth hooks
 */
export function useAuthMe() {
  return useQuery({
    queryKey: queryKeys.auth.me(),
    queryFn: () => fetcher('/auth/me'),
    staleTime: Infinity, // User profile seldom changes
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credentials: { email: string; password: string }) =>
      fetcher('/auth/login', {
        method: 'POST',
      }),
    onSuccess: async () => {
      // Invalidate user queries after successful login
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

/**
 * Tasks hooks
 */
export function useTasksList(filters?: { status?: string; assignedToId?: string }) {
  return useQuery({
    queryKey: queryKeys.tasks.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      return fetcher(`/tasks?${params}`);
    },
  });
}

export function useTaskDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(id),
    queryFn: () => fetcher(`/tasks/${id}`),
    enabled: !!id,
  });
}

export function useCreateTaskMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) =>
      fetcher('/tasks', {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}

export function useUpdateTaskMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) =>
      fetcher(`/tasks/${id}`, {
        method: 'PUT',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}

/**
 * Cases hooks
 */
export function useCasesList(filters?: { status?: string; clientId?: string }) {
  return useQuery({
    queryKey: queryKeys.cases.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      const basePath = getCaseCollectionPath();
      const query = params.toString();
      return fetcher(query ? `${basePath}?${query}` : basePath);
    },
  });
}

export function useCaseDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.cases.detail(id),
    queryFn: () => fetcher(getCaseDetailPath(id)),
    enabled: !!id,
  });
}

/**
 * Employees hooks
 */
export function useEmployeesList(filters?: { departmentId?: string; managerId?: string }) {
  return useQuery({
    queryKey: queryKeys.employees.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      return fetcher(`/employees?${params}`);
    },
  });
}

export function useEmployeeDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.employees.detail(id),
    queryFn: () => fetcher(`/employees/${id}`),
    enabled: !!id,
  });
}

/**
 * Managers hooks
 */
export function useManagersList() {
  return useQuery({
    queryKey: queryKeys.managers.list(),
    queryFn: () => fetcher<{ data: any[]; count: number }>('/managers'),
  });
}

export function useManagerDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.managers.detail(id),
    queryFn: () => fetcher(`/managers/${id}`),
    enabled: !!id,
  });
}

/**
 * Notifications hooks
 */
export function useNotificationsList(filters?: { isRead?: boolean }) {
  return useQuery({
    queryKey: queryKeys.notifications.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters ? { isRead: String(filters.isRead) } : {});
      return fetcher(`/notifications?${params}`);
    },
  });
}

export function useMarkNotificationReadMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      fetcher(`/notifications/${id}/read`, {
        method: 'PUT',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

/**
 * Generic API client hook
 * Usage: const { get, post } = useApi()
 */
export function useApi() {
  return {
    get: async <T = any>(url: string, options?: FetchOptions): Promise<T> => {
      return fetcher<T>(url, { ...options, method: 'GET' });
    },
    post: async <T = any>(url: string, data?: any, options?: FetchOptions): Promise<T> => {
      const body = data ? JSON.stringify(data) : undefined;
      return fetcher<T>(url, {
        ...options,
        method: 'POST',
        body,
      });
    },
    put: async <T = any>(url: string, data?: any, options?: FetchOptions): Promise<T> => {
      const body = data ? JSON.stringify(data) : undefined;
      return fetcher<T>(url, {
        ...options,
        method: 'PUT',
        body,
      });
    },
    patch: async <T = any>(url: string, data?: any, options?: FetchOptions): Promise<T> => {
      const body = data ? JSON.stringify(data) : undefined;
      return fetcher<T>(url, {
        ...options,
        method: 'PATCH',
        body,
      });
    },
    delete: async <T = any>(url: string, options?: FetchOptions): Promise<T> => {
      return fetcher<T>(url, { ...options, method: 'DELETE' });
    },
  };
}
