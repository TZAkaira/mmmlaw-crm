import {
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
  UseMutationResult,
} from '@tanstack/react-query';
import { useApi } from '../shared/lib/useApi';

// ============================================================================
// Query Keys - Cache management
// ============================================================================

export const intakeQueryKeys = {
  all: ['intakes'] as const,
  lists: () => [...intakeQueryKeys.all, 'list'] as const,
  list: (role?: string, filters?: Record<string, any>) =>
    [...intakeQueryKeys.lists(), { role, ...filters }] as const,
  details: () => [...intakeQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...intakeQueryKeys.details(), id] as const,
  admin: () => [...intakeQueryKeys.all, 'admin'] as const,
  adminPending: () => [...intakeQueryKeys.admin(), 'pending'] as const,
  adminAll: (tab?: string) => [...intakeQueryKeys.admin(), 'all', tab] as const,
  manager: () => [...intakeQueryKeys.all, 'manager'] as const,
  managerPending: () => [...intakeQueryKeys.manager(), 'pending'] as const,
  managerTab: (tab: ManagerWorkQueueTabKey) => [...intakeQueryKeys.manager(), 'tab', tab] as const,
  managerStats: (period: 'all' | '30d' | '90d') => [...intakeQueryKeys.manager(), 'stats', period] as const,
};

export const MANAGER_WORK_QUEUE_TABS = [
  { key: 'needs_review', label: 'Needs Review' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'deferred', label: 'Deferred' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'escalated', label: 'Escalated' },
  { key: 'history', label: 'History' },
] as const;

export type ManagerWorkQueueTabKey = (typeof MANAGER_WORK_QUEUE_TABS)[number]['key'];

// ============================================================================
// Type Definitions
// ============================================================================

export interface IntakeRequest {
  id: string;
  clientId: string;
  caseType: string;
  description: string;
  preferredArea?: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
  status: string;
  createdAt: string;
  reviewDeadline: string;
  reviewedAt?: string;
  acceptedAt?: string;
  escalatedToAdminAt?: string;
  submissionSnapshot?: string;
  assignedToManagerId?: string | null;
  reviewedByAdminId?: string | null;
  previousManagerId?: string | null;
  rejectionReason?: string | null;
  deferralReason?: string | null;
  client: {
    id: string;
    email: string;
    fullName: string;
    phone?: string;
  };
  assignedToManager?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
  previousManager?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
  reviewedByAdmin?: {
    id: string;
    email: string;
    fullName: string;
  } | null;
  createdCase?: {
    id: string;
    caseNumber: string;
    status: string;
    assignedEmployees?: Array<{
      role: string;
      employee: { id: string; fullName: string; email: string };
    }>;
  } | null;
  lifecycleEvents?: Array<{
    id: string;
    eventType: string;
    occurredAt: string;
    performedBy?: { id: string; fullName: string } | null;
    metadata?: string | null;
  }>;
}

export interface ManagerIntakeStats {
  needsReviewCount: number;
  convertedToCasesCount: number;
  completedCount: number;
  rejectedByMeCount: number;
}

export interface CreateIntakePayload {
  caseType: string;
  description: string;
  preferredArea?: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface AdminAssignPayload {
  managerId: string;
}

export interface RejectIntakePayload {
  rejectionReason: string;
}

export interface DeferIntakePayload {
  newManagerId: string;
  deferralReason: string;
}

export interface AcceptWithEmployeesPayload {
  employeeIds: string[];
  teamId?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  count?: number;
}

// ============================================================================
// Mutations - Write operations
// ============================================================================

/**
 * Create new intake request (CLIENT)
 */
export function useCreateIntakeMutation(): UseMutationResult<
  ApiResponse<IntakeRequest>,
  Error,
  CreateIntakePayload
> {
  const { post } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CreateIntakePayload) => {
      return post('/intakes', payload);
    },
    onSuccess: () => {
      // Invalidate related queries to refetch data
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.lists(),
      });
    },
  });
}

/**
 * Admin assigns intake to manager
 */
export function useAdminAssignIntakeMutation(
  intakeId: string
): UseMutationResult<ApiResponse<IntakeRequest>, Error, AdminAssignPayload> {
  const { post } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: AdminAssignPayload) => {
      return post(`/intakes/${intakeId}/admin/assign`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.adminPending(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.admin(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.manager(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.detail(intakeId),
      });
    },
  });
}

/**
 * Manager accepts intake and creates case
 */
export function useAcceptIntakeMutation(
  intakeId: string
): UseMutationResult<
  ApiResponse<{ intake: IntakeRequest; case: any }>,
  Error,
  void
> {
  const { post } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      return post(`/intakes/${intakeId}/manager/accept`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.manager(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.detail(intakeId),
      });
    },
  });
}

/**
 * Manager accepts intake and creates case with selected employees/team
 */
export function useAcceptIntakeWithEmployeesMutation(
  intakeId: string
): UseMutationResult<
  ApiResponse<{ intake: IntakeRequest; case: any; assignments: any }>,
  Error,
  AcceptWithEmployeesPayload
> {
  const { post } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: AcceptWithEmployeesPayload) => {
      return post(`/intakes/${intakeId}/manager/accept-with-employees`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.manager(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.detail(intakeId),
      });
    },
  });
}

/**
 * Manager rejects intake with reason
 */
export function useRejectIntakeMutation(
  intakeId: string
): UseMutationResult<
  ApiResponse<IntakeRequest>,
  Error,
  RejectIntakePayload
> {
  const { post } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: RejectIntakePayload) => {
      return post(`/intakes/${intakeId}/manager/reject`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.manager(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.detail(intakeId),
      });
    },
  });
}

/**
 * Manager defers intake to another manager
 */
export function useDeferIntakeMutation(
  intakeId: string
): UseMutationResult<ApiResponse<IntakeRequest>, Error, DeferIntakePayload> {
  const { post } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: DeferIntakePayload) => {
      return post(`/intakes/${intakeId}/manager/defer`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.manager(),
      });
      queryClient.invalidateQueries({
        queryKey: intakeQueryKeys.detail(intakeId),
      });
    },
  });
}

// ============================================================================
// Queries - Read operations
// ============================================================================

/**
 * Get all intakes (role-based filtering)
 */
export function useGetAllIntakes(
  filters?: Record<string, any>
): UseQueryResult<ApiResponse<IntakeRequest[]>, Error> {
  const { get } = useApi();

  return useQuery({
    queryKey: intakeQueryKeys.list(undefined, filters),
    queryFn: async () => {
      const queryString = filters
        ? '?' + new URLSearchParams(filters).toString()
        : '';
      return get(`/intakes${queryString}`);
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/**
 * Get single intake by ID
 */
export function useGetIntakeById(
  intakeId: string | null
): UseQueryResult<ApiResponse<IntakeRequest>, Error> {
  const { get } = useApi();

  return useQuery({
    queryKey: intakeQueryKeys.detail(intakeId || ''),
    queryFn: async () => {
      return get(`/intakes/${intakeId}`);
    },
    enabled: !!intakeId,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}

/**
 * Admin: Get pending intakes (SUBMITTED status)
 * Used to populate admin review queue
 */
export function useGetAdminPendingIntakes(): UseQueryResult<
  ApiResponse<IntakeRequest[]>,
  Error
> {
  const { get } = useApi();

  return useQuery({
    queryKey: intakeQueryKeys.adminPending(),
    queryFn: async () => {
      return get('/intakes/admin/pending');
    },
    staleTime: 30 * 1000, // 30 seconds - frequently updated
    // Auto-refetch every 30 seconds for real-time queue
    refetchInterval: 30 * 1000,
  });
}

/**
 * Manager: Get pending intakes assigned to them (ASSIGNED status)
 * Delegates to tab-based hook for consistency
 */
export function useGetManagerPendingIntakes(): UseQueryResult<
  ApiResponse<IntakeRequest[]>,
  Error
> {
  return useGetManagerTabIntakes('needs_review');
}

export function useGetManagerTabIntakes(tab: ManagerWorkQueueTabKey): UseQueryResult<ApiResponse<IntakeRequest[]>, Error> {
  const { get } = useApi();

  return useQuery({
    queryKey: intakeQueryKeys.managerTab(tab),
    queryFn: async () => {
      return get(`/intakes?tab=${tab}`);
    },
    staleTime: 30 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useManagerIntakeStats(period: 'all' | '30d' | '90d' = 'all'): UseQueryResult<ApiResponse<ManagerIntakeStats>, Error> {
  const { get } = useApi();

  return useQuery({
    queryKey: intakeQueryKeys.managerStats(period),
    queryFn: async () => {
      return get(`/intakes/manager/stats?period=${period}`);
    },
    staleTime: 60 * 1000,
  });
}

/**
 * Client: Get their own intakes
 * Filtered automatically by useGetAllIntakes based on role
 */
export function useGetClientIntakes(): UseQueryResult<
  ApiResponse<IntakeRequest[]>,
  Error
> {
  const { get } = useApi();

  return useQuery({
    queryKey: intakeQueryKeys.list('client'),
    queryFn: async () => {
      return get('/intakes'); // Role-based filtering happens in backend
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    refetchInterval: 5 * 60 * 1000, // Auto-refetch every 5 minutes
  });
}

// ============================================================================
// Helper Hooks - Combined operations
// ============================================================================

/**
 * Get admin pending intakes with formatted data for display
 * Includes countdown timers for SLA deadlines
 */
export function useFormattedAdminPendingIntakes() {
  const query = useGetAdminPendingIntakes();

  const formattedData = query.data?.data?.map((intake) => ({
    ...intake,
    priority: intake.priority as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW',
    isOverdue: new Date(intake.reviewDeadline) < new Date(),
    timeRemaining: getTimeRemaining(intake.reviewDeadline),
    priorityColor: getPriorityColor(intake.priority),
  }));

  return {
    ...query,
    data: formattedData || [],
  };
}

/**
 * Get manager pending intakes with formatted data
 * Includes SLA status and urgency indicators
 */
export function useFormattedManagerPendingIntakes() {
  const query = useGetManagerTabIntakes('needs_review');

  const formattedData = query.data?.data?.map((intake) => ({
    ...intake,
    priority: intake.priority as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW',
    isOverdue: new Date(intake.reviewDeadline) < new Date(),
    timeRemaining: getTimeRemaining(intake.reviewDeadline),
    priorityColor: getPriorityColor(intake.priority),
    urgencyBadge: getUrgencyBadge(intake.reviewDeadline),
  }));

  return {
    ...query,
    data: formattedData || [],
  };
}

export function useFormattedManagerTabIntakes(tab: ManagerWorkQueueTabKey) {
  const query = useGetManagerTabIntakes(tab);

  const formattedData = query.data?.data?.map((intake) => ({
    ...intake,
    priority: intake.priority as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW',
    isOverdue: intake.reviewDeadline
      ? new Date(intake.reviewDeadline) < new Date()
      : false,
    timeRemaining: intake.reviewDeadline
      ? getTimeRemaining(intake.reviewDeadline)
      : '-',
    priorityColor: getPriorityColor(intake.priority),
    urgencyBadge: intake.reviewDeadline
      ? getUrgencyBadge(intake.reviewDeadline)
      : 'NORMAL',
    statusDisplay: getStatusDisplay(intake.status),
    statusColor: getStatusColor(intake.status),
    daysAgo: getDaysAgo(intake.createdAt),
  }));

  return {
    ...query,
    data: formattedData || [],
  };
}

/**
 * Get client intakes with case status
 */
export function useFormattedClientIntakes() {
  const query = useGetClientIntakes();

  const formattedData = query.data?.data?.map((intake) => ({
    ...intake,
    statusDisplay: getStatusDisplay(intake.status),
    statusColor: getStatusColor(intake.status),
    daysAgo: getDaysAgo(intake.createdAt),
  }));

  return {
    ...query,
    data: formattedData || [],
  };
}

// ============================================================================
// Utility Functions - Formatting
// ============================================================================

function getTimeRemaining(deadline: string): string {
  const now = new Date();
  const deadlineDate = new Date(deadline);
  const diff = deadlineDate.getTime() - now.getTime();

  if (diff < 0) return 'Overdue';

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }

  return `${hours}h ${minutes}m`;
}

function getPriorityColor(
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW'
): string {
  const colors = {
    URGENT: 'red',
    HIGH: 'orange',
    MEDIUM: 'yellow',
    LOW: 'green',
  };
  return colors[priority];
}

function getStatusDisplay(status: string): string {
  const displayMap: Record<string, string> = {
    SUBMITTED: 'Pending Review',
    ASSIGNED: 'Under Review',
    ACCEPTED: 'Case Created',
    REJECTED: 'Rejected',
    DEFERRED: 'Deferred',
    ESCALATED_TO_ADMIN: 'Escalated',
    IN_PROGRESS: 'In Progress',
    COMPLETED: 'Completed',
  };
  return displayMap[status] || status;
}

function getStatusColor(status: string): string {
  const colorMap: Record<string, string> = {
    SUBMITTED: 'blue',
    ASSIGNED: 'yellow',
    ACCEPTED: 'green',
    REJECTED: 'red',
    DEFERRED: 'orange',
    ESCALATED_TO_ADMIN: 'red',
    IN_PROGRESS: 'blue',
    COMPLETED: 'green',
  };
  return colorMap[status] || 'gray';
}

function getUrgencyBadge(deadline: string): string {
  const now = new Date();
  const deadlineDate = new Date(deadline);
  const hours = (deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (hours < 0) return 'OVERDUE';
  if (hours < 4) return 'CRITICAL';
  if (hours < 8) return 'URGENT';
  if (hours < 24) return 'HIGH';
  return 'NORMAL';
}

function getDaysAgo(createdAt: string): string {
  const now = new Date();
  const created = new Date(createdAt);
  const days = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));

  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

// ============================================================================
// Admin All Intakes (Tab-based Dashboard)
// ============================================================================

const TAB_STATUS_MAP: Record<string, string> = {
  pending: 'SUBMITTED',
  assigned: 'ASSIGNED',
  in_progress: 'IN_PROGRESS',
  completed: 'COMPLETED',
  rejected: 'REJECTED',
};

export function useGetAdminAllIntakes(
  tab: string
): UseQueryResult<ApiResponse<IntakeRequest[]>, Error> {
  const { get } = useApi();
  const status = TAB_STATUS_MAP[tab] || '';

  return useQuery({
    queryKey: intakeQueryKeys.adminAll(tab),
    queryFn: async () => get(`/intakes${status ? `?status=${status}` : ''}`),
    staleTime: 30 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useFormattedAdminAllIntakes(tab: string) {
  const query = useGetAdminAllIntakes(tab);

  const formattedData = query.data?.data?.map((intake) => ({
    ...intake,
    priority: intake.priority as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW',
    isOverdue: intake.reviewDeadline
      ? new Date(intake.reviewDeadline) < new Date()
      : false,
    timeRemaining: intake.reviewDeadline
      ? getTimeRemaining(intake.reviewDeadline)
      : '-',
    priorityColor: getPriorityColor(intake.priority as any),
    statusDisplay: getStatusDisplay(intake.status),
    statusColor: getStatusColor(intake.status),
    daysAgo: getDaysAgo(intake.createdAt),
  }));

  return {
    ...query,
    data: formattedData || [],
  };
}

export default {
  // Mutations
  useCreateIntakeMutation,
  useAdminAssignIntakeMutation,
  useAcceptIntakeMutation,
  useAcceptIntakeWithEmployeesMutation,
  useRejectIntakeMutation,
  useDeferIntakeMutation,

  // Queries
  useGetAllIntakes,
  useGetIntakeById,
  useGetAdminPendingIntakes,
  useGetManagerPendingIntakes,
  useGetManagerTabIntakes,
  useManagerIntakeStats,
  useGetClientIntakes,
  useGetAdminAllIntakes,

  // Formatted helpers
  useFormattedAdminPendingIntakes,
  useFormattedManagerPendingIntakes,
  useFormattedManagerTabIntakes,
  useFormattedClientIntakes,
  useFormattedAdminAllIntakes,

  // Query keys
  intakeQueryKeys,
};
