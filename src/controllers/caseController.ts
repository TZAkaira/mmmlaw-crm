/**
 * Case Controller
 * 
 * React Query hooks for case operations.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { get, post, put, del } from '@/services/infrastructure/http/client';
import type { Case } from '@/models';
import { getCaseCollectionPath, getCaseDetailPath } from '@/shared/lib/caseEndpoints';

/**
 * Get cases list with filters
 */
export function useCasesList(filters?: { status?: string; clientId?: string }) {
  return useQuery({
    queryKey: queryKeys.cases.list(filters),
    queryFn: () => {
      const params = new URLSearchParams(filters || {});
      const basePath = getCaseCollectionPath();
      const query = params.toString();
      return get<Case[]>(query ? `${basePath}?${query}` : basePath);
    },
  });
}

/**
 * Get case by ID
 */
export function useCaseDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.cases.detail(id),
    queryFn: () => get<Case>(getCaseDetailPath(id)),
    enabled: !!id,
  });
}

/**
 * Create case mutation
 */
export function useCreateCaseMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: Partial<Case>) => post<Case>('/cases', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.cases.all });
    },
  });
}

/**
 * Update case mutation
 */
export function useUpdateCaseMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: Partial<Case>) => put<Case>(`/cases/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.cases.detail(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.cases.all });
    },
  });
}

/**
 * Delete case mutation
 */
export function useDeleteCaseMutation(id: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => del<void>(`/cases/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.cases.all });
    },
  });
}

/**
 * Get cases by client ID
 */
export function useCasesByClient(clientId: string) {
  return useQuery({
    queryKey: queryKeys.cases.byClient(clientId),
    queryFn: () => get<Case[]>(`/cases?clientId=${clientId}`),
    enabled: !!clientId,
  });
}
