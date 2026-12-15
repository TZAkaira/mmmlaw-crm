/**
 * TanStack Query Key Factory
 * 
 * Centralized, type-safe query key definitions.
 * Use with useQuery/useSuspenseQuery and setQueryData for cache invalidation.
 * 
 * Reference: https://tanstack.com/query/latest/docs/react/guides/important-defaults
 */

export const queryKeys = {
  // Auth
  auth: {
    all: ['auth'] as const,
    me: () => [...queryKeys.auth.all, 'me'] as const,
  },

  // Users
  users: {
    all: ['users'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.users.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.users.all, 'detail', id] as const,
  },

  // Employees
  employees: {
    all: ['employees'] as const,
    list: (filters?: { departmentId?: string; managerId?: string }) =>
      [...queryKeys.employees.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.employees.all, 'detail', id] as const,
    attendance: (id: string, date?: string) => [...queryKeys.employees.all, 'attendance', id, date] as const,
  },

  // Managers
  managers: {
    all: ['managers'] as const,
    list: () => [...queryKeys.managers.all, 'list'] as const,
    detail: (id: string) => [...queryKeys.managers.all, 'detail', id] as const,
  },

  // Clients
  clients: {
    all: ['clients'] as const,
    list: (filters?: Record<string, any>) => [...queryKeys.clients.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.clients.all, 'detail', id] as const,
  },

  // Tasks
  tasks: {
    all: ['tasks'] as const,
    list: (filters?: { status?: string; assignedToId?: string; caseId?: string }) =>
      [...queryKeys.tasks.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.tasks.all, 'detail', id] as const,
    byCase: (caseId: string) => [...queryKeys.tasks.all, 'byCase', caseId] as const,
    byAssignee: (assigneeId: string) => [...queryKeys.tasks.all, 'byAssignee', assigneeId] as const,
  },

  // Cases
  cases: {
    all: ['cases'] as const,
    list: (filters?: { status?: string; clientId?: string }) =>
      [...queryKeys.cases.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.cases.all, 'detail', id] as const,
    byClient: (clientId: string) => [...queryKeys.cases.all, 'byClient', clientId] as const,
  },

  // Case Updates
  caseUpdates: {
    all: ['caseUpdates'] as const,
    byCase: (caseId: string) => [...queryKeys.caseUpdates.all, 'byCase', caseId] as const,
  },

  // Documents
  documents: {
    all: ['documents'] as const,
    list: (filters?: { caseId?: string }) => [...queryKeys.documents.all, 'list', filters] as const,
    detail: (id: string) => [...queryKeys.documents.all, 'detail', id] as const,
    byCase: (caseId: string) => [...queryKeys.documents.all, 'byCase', caseId] as const,
  },

  // Notifications
  notifications: {
    all: ['notifications'] as const,
    list: (filters?: { isRead?: boolean }) => [...queryKeys.notifications.all, 'list', filters] as const,
  },

  // Attendance
  attendance: {
    all: ['attendance'] as const,
    list: (filters?: { employeeId?: string; date?: string }) =>
      [...queryKeys.attendance.all, 'list', filters] as const,
  },

  // System Logs
  systemLogs: {
    all: ['systemLogs'] as const,
    list: (filters?: { action?: string; resourceType?: string }) =>
      [...queryKeys.systemLogs.all, 'list', filters] as const,
  },

  // Intakes
  intakes: {
    all: ['intakes'] as const,
    lists: () => [...queryKeys.intakes.all, 'list'] as const,
    list: (filters?: { status?: string; priority?: string; managerId?: string }) =>
      [...queryKeys.intakes.lists(), filters] as const,
    details: () => [...queryKeys.intakes.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.intakes.details(), id] as const,
    admin: () => [...queryKeys.intakes.all, 'admin'] as const,
    adminPending: () => [...queryKeys.intakes.admin(), 'pending'] as const,
    manager: () => [...queryKeys.intakes.all, 'manager'] as const,
    managerPending: () => [...queryKeys.intakes.manager(), 'pending'] as const,
  },
} as const;

/**
 * Query key type inference
 */
export type QueryKeyFactory = typeof queryKeys;
