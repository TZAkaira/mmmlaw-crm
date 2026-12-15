/**
 * useIntakeQueries Hook Module
 * 
 * Centralized React Query hooks for all intake request operations.
 * Manages fetching, creating, accepting, rejecting, and deferring intakes.
 * 
 * Features:
 * - Automatic cache invalidation on mutations
 * - Consistent error handling
 * - Response typing from backend
 * - Optimistic updates support
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../lib/queryKeys';

// ============================================================================
// Types
// ============================================================================

export interface IntakeRequest {
  id: string;
  clientId: string;
  client: {
    id: string;
    email: string;
    fullName: string;
    phone?: string;
  };
  caseType: string;
  description: string;
  preferredArea?: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'SUBMITTED' | 'ASSIGNED' | 'ACCEPTED' | 'REJECTED' | 'DEFERRED' | 'ESCALATED_TO_ADMIN' | 'IN_PROGRESS' | 'COMPLETED';
  createdAt: string;
  reviewDeadline: string;
  reviewedAt?: string;
  acceptedAt?: string;
  escalatedToAdminAt?: string;
  assignedToManagerId?: string;
  assignedToManager?: {
    id: string;
    email: string;
    fullName: string;
  };
  reviewedByAdminId?: string;
  previousManagerId?: string;
  rejectionReason?: string;
  deferralReason?: string;
  createdCaseId?: string;
  submissionSnapshot?: string;
  createdCase?: {
    id: string;
    caseNumber: string;
    status: string;
    assignedEmployees?: Array<{
      role: string;
      employee: { id: string; fullName: string; email: string };
    }>;
  };
  lifecycleEvents?: Array<{
    id: string;
    eventType: string;
    occurredAt: string;
    performedBy?: { id: string; fullName: string };
    metadata?: string;
  }>;
  auditLog?: Array<{
    id: string;
    action: string;
    entityType: string;
    performedById: string;
    performedBy?: {
      id: string;
      email: string;
      fullName: string;
    };
    details?: any;
    timestamp: string;
  }>;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  count?: number;
}

// ============================================================================
// API Client Configuration
// ============================================================================

// Same origin as the rest of the app ('/api' unless VITE_API_URL is set).
import { API_BASE_URL } from '@/services/api';

async function apiCall<T>(
  endpoint: string,
  options?: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    body?: any;
    headers?: Record<string, string>;
  }
): Promise<T> {
  const token = localStorage.getItem('auth_token');

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: options?.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `API Error: ${response.statusText}`);
  }

  return response.json();
}

// ============================================================================
// Query Hooks (Fetch Data)
// ============================================================================

/**
 * Get all intakes with role-based filtering
 * - ADMIN: All intakes
 * - MANAGER: Only their queue
 * - CLIENT: Only their own intakes
 */
export function useGetIntakes(filters?: { status?: string; priority?: string; managerId?: string }) {
  return useQuery({
    queryKey: queryKeys.intakes.list(filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.priority) params.append('priority', filters.priority);
      if (filters?.managerId) params.append('managerId', filters.managerId);

      const response = await apiCall<ApiResponse<IntakeRequest[]>>(
        `/intakes${params.toString() ? `?${params.toString()}` : ''}`
      );
      return response.data;
    },
  });
}

/**
 * Get single intake by ID with full details and audit trail
 */
export function useGetIntakeById(intakeId: string) {
  return useQuery({
    queryKey: queryKeys.intakes.detail(intakeId),
    queryFn: async () => {
      const response = await apiCall<ApiResponse<IntakeRequest>>(`/intakes/${intakeId}`);
      return response.data;
    },
    enabled: !!intakeId,
  });
}

/**
 * Get all pending intakes for ADMIN review (SUBMITTED status)
 * Ordered by deadline (urgent first)
 */
export function useGetAdminPendingIntakes() {
  return useQuery({
    queryKey: queryKeys.intakes.adminPending(),
    queryFn: async () => {
      const response = await apiCall<ApiResponse<IntakeRequest[]>>('/intakes/admin/pending');
      return response.data;
    },
  });
}

/**
 * Get all pending intakes for MANAGER processing (ASSIGNED status)
 * Ordered by deadline
 */
export function useGetManagerPendingIntakes() {
  return useQuery({
    queryKey: queryKeys.intakes.managerPending(),
    queryFn: async () => {
      const response = await apiCall<ApiResponse<IntakeRequest[]>>('/intakes/manager/pending');
      return response.data;
    },
  });
}

/**
 * Get all intakes for specific client
 */
export function useGetClientIntakes(clientId: string) {
  return useQuery({
    queryKey: ['intakes', 'client', clientId],
    queryFn: async () => {
      const response = await apiCall<ApiResponse<IntakeRequest[]>>(
        `/intakes?clientId=${clientId}`
      );
      return response.data;
    },
    enabled: !!clientId,
  });
}

// ============================================================================
// Mutation Hooks (Create/Update Data)
// ============================================================================

/**
 * Create new intake request (CLIENT submits)
 * Returns: Created intake with id and status=SUBMITTED
 */
export function useCreateIntakeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: {
      caseType: string;
      description: string;
      preferredArea?: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    }) => {
      const response = await apiCall<ApiResponse<IntakeRequest>>('/intakes', {
        method: 'POST',
        body: data,
      });
      return response.data;
    },
    onSuccess: () => {
      // Invalidate all intake lists since new intake was created
      queryClient.invalidateQueries({ queryKey: queryKeys.intakes.lists() });
    },
  });
}

/**
 * Admin assigns intake to a manager (status: SUBMITTED → ASSIGNED)
 * Parameters: intakeid, managerId
 * Returns: Updated intake
 */
export function useAdminAssignIntakeMutation(intakeId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (managerId: string) => {
      const response = await apiCall<ApiResponse<IntakeRequest>>(
        `/intakes/${intakeId}/admin/assign`,
        {
          method: 'POST',
          body: { managerId },
        }
      );
      return response.data;
    },
    onSuccess: (data) => {
      // Invalidate admin pending queue
      queryClient.invalidateQueries({ queryKey: queryKeys.intakes.adminPending() });
      // Update the specific intake detail
      queryClient.setQueryData(queryKeys.intakes.detail(intakeId), data);
    },
  });
}

/**
 * Manager accepts intake and creates case (status: ASSIGNED → ACCEPTED)
 * Creates new Case with CAS-YYYY-XXXXX number
 * Returns: { intake: updated intake, case: created case }
 */
export function useAcceptIntakeMutation(intakeId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const response = await apiCall<
        ApiResponse<{ intake: IntakeRequest; case: any }>
      >(`/intakes/${intakeId}/manager/accept`, {
        method: 'POST',
      });
      return response.data;
    },
    onSuccess: (data) => {
      // Invalidate manager pending queue
      queryClient.invalidateQueries({ queryKey: queryKeys.intakes.managerPending() });
      // Update the specific intake detail
      queryClient.setQueryData(queryKeys.intakes.detail(intakeId), data.intake);
      // Optionally invalidate cases list (new case created)
      queryClient.invalidateQueries({ queryKey: queryKeys.cases.all });
    },
  });
}

/**
 * Manager rejects intake with mandatory reason (status: ASSIGNED → REJECTED)
 * Validation: reason must be >= 10 characters
 * Returns: Updated intake
 */
export function useRejectIntakeMutation(intakeId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (rejectionReason: string) => {
      if (!rejectionReason || rejectionReason.trim().length < 10) {
        throw new Error('Rejection reason must be at least 10 characters');
      }

      const response = await apiCall<ApiResponse<IntakeRequest>>(
        `/intakes/${intakeId}/manager/reject`,
        {
          method: 'POST',
          body: { rejectionReason },
        }
      );
      return response.data;
    },
    onSuccess: (data) => {
      // Invalidate manager pending queue
      queryClient.invalidateQueries({ queryKey: queryKeys.intakes.managerPending() });
      // Update the specific intake detail
      queryClient.setQueryData(queryKeys.intakes.detail(intakeId), data);
    },
  });
}

/**
 * Manager defers intake to another manager (status: ASSIGNED → DEFERRED)
 * SAME intake is reassigned (not creating new intake)
 * Parameters: newManagerId, optional deferralReason
 * Returns: Updated intake with new assignment
 */
export function useDeferIntakeMutation(intakeId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: { newManagerId: string; deferralReason?: string }) => {
      if (!data.newManagerId) {
        throw new Error('Please select a manager to defer to');
      }

      const response = await apiCall<ApiResponse<IntakeRequest>>(
        `/intakes/${intakeId}/manager/defer`,
        {
          method: 'POST',
          body: data,
        }
      );
      return response.data;
    },
    onSuccess: (data) => {
      // Invalidate both old and new manager pending queues
      queryClient.invalidateQueries({ queryKey: queryKeys.intakes.managerPending() });
      // Update the specific intake detail
      queryClient.setQueryData(queryKeys.intakes.detail(intakeId), data);
    },
  });
}

/**
 * Get all intakes (admin view)
 * Can filter by status, priority, manager assignment
 */
export function useGetAllIntakes(filters?: {
  status?: string;
  priority?: string;
  managerId?: string;
}) {
  return useQuery({
    queryKey: queryKeys.intakes.list(filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.priority) params.append('priority', filters.priority);
      if (filters?.managerId) params.append('managerId', filters.managerId);

      const response = await apiCall<ApiResponse<IntakeRequest[]>>(
        `/intakes${params.toString() ? `?${params.toString()}` : ''}`
      );
      return response.data;
    },
  });
}

export default {
  useGetIntakes,
  useGetIntakeById,
  useGetAdminPendingIntakes,
  useGetManagerPendingIntakes,
  useGetClientIntakes,
  useCreateIntakeMutation,
  useAdminAssignIntakeMutation,
  useAcceptIntakeMutation,
  useRejectIntakeMutation,
  useDeferIntakeMutation,
  useGetAllIntakes,
};
