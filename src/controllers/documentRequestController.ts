import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const getApiBaseUrl = (): string => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return '/api';
  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
};

const API_BASE_URL = getApiBaseUrl();

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${url}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || res.statusText);
  }
  return res.json();
}

async function apiJson<T>(url: string, method: string, body?: any): Promise<T> {
  return apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export const docRequestKeys = {
  all: ['document-requests'] as const,
  list: (filters?: Record<string, any>) => [...docRequestKeys.all, 'list', filters] as const,
  byCase: (caseId: string) => [...docRequestKeys.all, 'case', caseId] as const,
  detail: (id: string) => [...docRequestKeys.all, 'detail', id] as const,
  overdue: ['document-requests', 'overdue'] as const,
};

export function useDocumentRequests(filters?: { caseId?: string; status?: string; overdueOnly?: boolean }) {
  const params = new URLSearchParams();
  if (filters?.caseId) params.set('caseId', filters.caseId);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.overdueOnly) params.set('overdueOnly', 'true');
  const query = params.toString();

  return useQuery({
    queryKey: docRequestKeys.list(filters),
    queryFn: () => apiFetch<any>(`/document-requests${query ? `?${query}` : ''}`),
  });
}

export function useDocumentRequestsByCase(caseId: string) {
  return useQuery({
    queryKey: docRequestKeys.byCase(caseId),
    queryFn: () => apiFetch<any>(`/document-requests/case/${caseId}`),
    enabled: !!caseId,
  });
}

export function useOverdueDocumentRequests() {
  return useQuery({
    queryKey: docRequestKeys.overdue,
    queryFn: () => apiFetch<any>('/document-requests/overdue'),
  });
}

export function useDocumentRequestDetail(id: string) {
  return useQuery({
    queryKey: docRequestKeys.detail(id),
    queryFn: () => apiFetch<any>(`/document-requests/${id}`),
    enabled: !!id,
  });
}

export function useCreateDocumentRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      caseId: string;
      title: string;
      description?: string;
      category?: string;
      // Optional: staff requests default to the case's client server-side.
      assignedToId?: string;
      dueDate?: string;
    }) => apiJson<any>('/document-requests', 'POST', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: docRequestKeys.all });
    },
  });
}

export function useUpdateDocumentRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; title?: string; description?: string; dueDate?: string; category?: string }) =>
      apiJson<any>(`/document-requests/${id}`, 'PUT', data),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: docRequestKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: docRequestKeys.all });
    },
  });
}

export function useFulfillDocumentRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ requestId, file }: { requestId: string; file: File }) => {
      const formData = new FormData();
      formData.append('file', file);
      return apiFetch<any>(`/document-requests/${requestId}/fulfill`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: docRequestKeys.all });
    },
  });
}

export function useCancelDocumentRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiJson<any>(`/document-requests/${id}/cancel`, 'POST', { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: docRequestKeys.all });
    },
  });
}

export function useWaiveDocumentRequestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiJson<any>(`/document-requests/${id}/waive`, 'POST', { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: docRequestKeys.all });
    },
  });
}
