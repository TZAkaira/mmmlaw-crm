/**
 * Task Controller
 * 
 * React Query hooks for task operations.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { get, post, put, del } from '@/services/infrastructure/http/client';
import type { Task } from '@/models';

/**
 * Get tasks list with filters
 */
export function useTasksList(filters?: { status?: string; assignedToId?: string; caseId?: string }) {
  return useQuery({
    queryKey: queryKeys.tasks.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      return get<Task[]>(`/tasks?${params}`);
    },
  });
}

/**
 * Get task by ID
 */
export function useTaskDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(id),
    queryFn: () => get<Task>(`/tasks/${id}`),
    enabled: !!id,
  });
}

/**
 * Create task mutation
 */
export function useCreateTaskMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: Partial<Task>) => post<Task>('/tasks', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}

/**
 * Update task mutation
 */
export function useUpdateTaskMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: Partial<Task>) => put<Task>(`/tasks/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}

/**
 * Delete task mutation
 */
export function useDeleteTaskMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => del<void>(`/tasks/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}

/**
 * Get tasks by case ID
 */
export function useTasksByCase(caseId: string) {
  return useQuery({
    queryKey: queryKeys.tasks.byCase(caseId),
    queryFn: () => get<Task[]>(`/tasks?caseId=${caseId}`),
    enabled: !!caseId,
  });
}

/**
 * Get tasks assigned to user
 */
export function useTasksByAssignee(assigneeId: string) {
  return useQuery({
    queryKey: queryKeys.tasks.byAssignee(assigneeId),
    queryFn: () => get<Task[]>(`/tasks?assignedToId=${assigneeId}`),
    enabled: !!assigneeId,
  });
}
