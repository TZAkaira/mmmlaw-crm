/**
 * Notification Controller
 * 
 * React Query hooks for notification operations.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { get, patch, del } from '@/services/infrastructure/http/client';
import type { Notification } from '@/models';

/**
 * Get notifications list
 */
export function useNotificationsList(filters?: { isRead?: boolean }) {
  return useQuery({
    queryKey: queryKeys.notifications.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters ? { isRead: String(filters.isRead) } : {});
      return get<Notification[]>(`/notifications?${params}`);
    },
  });
}

/**
 * Mark notification as read
 */
export function useMarkNotificationReadMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => patch<Notification>(`/notifications/${id}/read`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

/**
 * Mark all notifications as read
 */
export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => patch<void>('/notifications/read-all', {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

/**
 * Delete notification
 */
export function useDeleteNotificationMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => del<void>(`/notifications/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}
