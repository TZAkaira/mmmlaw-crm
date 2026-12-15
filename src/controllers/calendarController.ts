import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const getApiBaseUrl = (): string => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return '/api';
  const s = configured.replace(/\/+$/, '');
  return s.endsWith('/api') ? s : `${s}/api`;
};
const API_BASE_URL = getApiBaseUrl();

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function apiJson<T>(url: string, method: string, body?: any): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || res.statusText);
  return res.json();
}

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  kind: string;
  status: string;
  priority: string;
  startAt: string;
  allDay: boolean;
  relatedCaseId?: string | null;
  relatedTaskId?: string | null;
  relatedCase?: { id: string; caseNumber: string; title: string } | null;
  sourceType?: string | null;
  reminderMinutesBefore?: number | null;
  reminderAt?: string | null;
}

export interface CreateEventInput {
  title: string;
  description?: string;
  startAt: string;
  allDay?: boolean;
  priority?: 'HIGH' | 'MEDIUM' | 'LOW';
  reminderMinutesBefore?: number | null;
  relatedCaseId?: string | null;
  audience?: 'JUST_ME' | 'CLIENT' | 'TEAM' | 'CLIENT_TEAM';
}

export const calendarKeys = {
  all: ['calendar-events'] as const,
  range: (from?: string, to?: string) => ['calendar-events', from, to] as const,
};

export function useCalendarEvents(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const q = params.toString();
  return useQuery({
    queryKey: calendarKeys.range(from, to),
    queryFn: () => apiJson<{ data: CalendarEvent[] }>(`/calendar-events${q ? `?${q}` : ''}`, 'GET'),
    staleTime: 30 * 1000,
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEventInput) => apiJson('/calendar-events', 'POST', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useUpdateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: CreateEventInput & { id: string }) =>
      apiJson(`/calendar-events/${id}`, 'PUT', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiJson(`/calendar-events/${id}`, 'DELETE'),
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

export function useCompleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      apiJson(`/calendar-events/${id}/complete`, 'PATCH', { completed }),
    onSuccess: () => qc.invalidateQueries({ queryKey: calendarKeys.all }),
  });
}

// Reminder presets (minutes before). "Same day" ~ 8am morning-of is approximated
// as 8h before for a typical daytime event; the backend stores the exact minutes.
export const REMINDER_PRESETS: { label: string; value: number | null }[] = [
  { label: 'None', value: null },
  { label: 'Same day (morning)', value: 8 * 60 },
  { label: '1 hour before', value: 60 },
  { label: '1 day before', value: 24 * 60 },
  { label: '2 days before', value: 2 * 24 * 60 },
  { label: '7 days before', value: 7 * 24 * 60 },
];

export const KIND_COLORS: Record<string, string> = {
  MANUAL: 'bg-blue-500',
  MEETING: 'bg-blue-500',
  TASK: 'bg-green-500',
  COURT_HEARING: 'bg-purple-500',
  DOC_REQUEST: 'bg-orange-500',
  POA_EXPIRY: 'bg-red-500',
  CASE_DEADLINE: 'bg-red-500',
  DEADLINE: 'bg-red-500',
};

export const KIND_SOURCE_LABEL: Record<string, string> = {
  TASK: 'Generated from Task',
  COURT_HEARING: 'Generated from Court Hearing',
  DOC_REQUEST: 'Generated from Document Request',
  POA_EXPIRY: 'Generated from POA',
  CASE_DEADLINE: 'Generated from Case Deadline',
  DEADLINE: 'Generated from Deadline',
};
