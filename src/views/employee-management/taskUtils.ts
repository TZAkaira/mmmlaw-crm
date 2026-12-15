import { enumLabel } from '@/shared/lib/enumLabel';

export interface ApiTaskItem {
  id: string;
  taskId?: string | null;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  deadline?: string | null;
  dueDate?: string | null;
  createdAt?: string;
  notes?: string | null;
  estimatedTime?: number | null;
  actualTime?: number | null;
  caseId?: string | null;
  caseNumber?: string | null;
  caseTitle?: string | null;
  assigneeId?: string | null;
  assignedToName?: string | null;
  caseFromIntake?: {
    id?: string | null;
    caseNumber?: string | null;
    title?: string | null;
  } | null;
  relatedCase?: {
    id?: string | null;
    caseNumber?: string | null;
    title?: string | null;
  } | null;
}

type GetFn = <T = any>(url: string) => Promise<T>;
type PutFn = <T = any>(url: string, data?: any) => Promise<T>;

function isNotFoundError(error: unknown): boolean {
  return error instanceof Error && /not found/i.test(error.message);
}

export async function fetchEmployeeTasksResponse(
  get: GetFn
): Promise<{ data: ApiTaskItem[] }> {
  try {
    return await get<{ data: ApiTaskItem[] }>('/employee/tasks');
  } catch (error) {
    if (isNotFoundError(error)) {
      return get<{ data: ApiTaskItem[] }>('/tasks');
    }
    throw error;
  }
}

export async function fetchEmployeeTaskDetailResponse(
  get: GetFn,
  taskId: string
): Promise<{ data: ApiTaskItem }> {
  try {
    return await get<{ data: ApiTaskItem }>(`/employee/tasks/${taskId}`);
  } catch (error) {
    if (isNotFoundError(error)) {
      return get<{ data: ApiTaskItem }>(`/tasks/${taskId}`);
    }
    throw error;
  }
}

export async function updateEmployeeTaskWithFallback(
  put: PutFn,
  taskId: string,
  payload: Record<string, unknown>
): Promise<unknown> {
  try {
    return await put(`/employee/tasks/${taskId}`, payload);
  } catch (error) {
    if (isNotFoundError(error)) {
      return put(`/tasks/${taskId}`, payload);
    }
    throw error;
  }
}

export type TaskViewStatus =
  | 'in-progress'
  | 'completed'
  | 'pending'
  | 'overdue'
  | 'cancelled';

export type TaskViewPriority = 'high' | 'medium' | 'low';

export interface TaskViewItem {
  id: string;
  taskRef: string;
  title: string;
  description: string;
  status: TaskViewStatus;
  priority: TaskViewPriority;
  deadline: string;
  assignedDate: string;
  notes: string;
  progress: number;
  caseId?: string | null;
  caseNumber?: string | null;
  caseTitle?: string | null;
  assigneeId?: string | null;
  assignedToName?: string | null;
  estimatedTime?: number | null;
  actualTime?: number | null;
}

export function normalizeTaskStatus(status?: string | null): TaskViewStatus {
  const value = (status || '').toUpperCase();

  switch (value) {
    case 'IN_PROGRESS':
      return 'in-progress';
    case 'COMPLETED':
      return 'completed';
    case 'DELAYED':
      return 'overdue';
    case 'CANCELLED':
      return 'cancelled';
    case 'PENDING':
    default:
      return 'pending';
  }
}

export function normalizeTaskPriority(priority?: string | null): TaskViewPriority {
  const value = (priority || '').toUpperCase();

  if (value === 'HIGH' || value === 'URGENT' || value === 'CRITICAL') {
    return 'high';
  }

  if (value === 'LOW') {
    return 'low';
  }

  return 'medium';
}

export function estimateProgressFromStatus(status: TaskViewStatus): number {
  switch (status) {
    case 'completed':
      return 100;
    case 'in-progress':
      return 60;
    case 'overdue':
      return 25;
    case 'cancelled':
      return 0;
    case 'pending':
    default:
      return 15;
  }
}

export function mapApiTaskToView(task: ApiTaskItem): TaskViewItem {
  const normalizedStatus = normalizeTaskStatus(task.status);
  const deadline = task.deadline || task.dueDate || new Date().toISOString();
  const assignedDate = task.createdAt || deadline;
  const linkedCase = task.caseFromIntake || task.relatedCase;
  const resolvedCaseId = task.caseId || linkedCase?.id || null;
  const resolvedCaseNumber = task.caseNumber || linkedCase?.caseNumber || null;
  const resolvedCaseTitle = task.caseTitle || linkedCase?.title || null;

  return {
    id: task.id,
    taskRef: task.taskId || task.id,
    title: task.title,
    description: task.description || '',
    status: normalizedStatus,
    priority: normalizeTaskPriority(task.priority),
    deadline,
    assignedDate,
    notes: task.notes || '',
    progress: estimateProgressFromStatus(normalizedStatus),
    caseId: resolvedCaseId,
    caseNumber: resolvedCaseNumber,
    caseTitle: resolvedCaseTitle,
    assigneeId: task.assigneeId,
    assignedToName: task.assignedToName,
    estimatedTime: task.estimatedTime,
    actualTime: task.actualTime,
  };
}

export function getStatusColor(status: TaskViewStatus): string {
  switch (status) {
    case 'completed':
      return 'bg-[#2E7D5B]/10 text-[#2E7D5B]';
    case 'in-progress':
      return 'bg-[#0F3B2E]/10 text-[#0F3B2E]';
    case 'overdue':
      return 'bg-[#C04B4B]/10 text-[#C04B4B]';
    case 'cancelled':
      return 'bg-[#9A9A9A]/15 text-[#6F6F6F]';
    case 'pending':
    default:
      return 'bg-[#C6A85E]/10 text-[#C6A85E]';
  }
}

export function getPriorityColor(priority: TaskViewPriority): string {
  switch (priority) {
    case 'high':
      return 'bg-[#C04B4B]';
    case 'low':
      return 'bg-[#2E7D5B]';
    case 'medium':
    default:
      return 'bg-[#C6A85E]';
  }
}

const viewToDbTaskStatus: Record<string, string> = {
  'completed': 'COMPLETED',
  'in-progress': 'IN_PROGRESS',
  'overdue': 'DELAYED',
  'cancelled': 'CANCELLED',
  'pending': 'PENDING',
};

export function getStatusLabel(status: TaskViewStatus, _isArabic: boolean): string {
  const dbKey = viewToDbTaskStatus[status] || status.toUpperCase().replace(/-/g, '_');
  return enumLabel('taskStatus', dbKey);
}

export function getPriorityLabel(priority: TaskViewPriority, _isArabic: boolean): string {
  return enumLabel('priority', priority.toUpperCase());
}

export function formatDate(value?: string | null, locale: string = 'en-US'): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(locale);
}
