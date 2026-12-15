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

// ---------- query keys ----------

export const documentKeys = {
  all: ['documents'] as const,
  list: (filters?: Record<string, any>) => [...documentKeys.all, 'list', filters] as const,
  detail: (id: string) => [...documentKeys.all, 'detail', id] as const,
  labels: ['document-labels'] as const,
};

// ---------- queries ----------

export function useDocuments(filters?: {
  caseId?: string;
  intakeRequestId?: string;
  category?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const params = new URLSearchParams();
  if (filters?.caseId) params.set('caseId', filters.caseId);
  if (filters?.intakeRequestId) params.set('intakeRequestId', filters.intakeRequestId);
  if (filters?.category) params.set('category', filters.category);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.page) params.set('page', String(filters.page));
  if (filters?.limit) params.set('limit', String(filters.limit));

  const query = params.toString();
  return useQuery({
    queryKey: documentKeys.list(filters),
    queryFn: () => apiFetch<any>(`/documents${query ? `?${query}` : ''}`),
  });
}

export function useDocumentDetail(id: string) {
  return useQuery({
    queryKey: documentKeys.detail(id),
    queryFn: () => apiFetch<any>(`/documents/${id}`),
    enabled: !!id,
  });
}

export function useDocumentLabels() {
  return useQuery({
    queryKey: documentKeys.labels,
    queryFn: () => apiFetch<any>('/document-labels'),
    // Labels rarely change; cache for 30 min so every case-detail mount doesn't
    // refetch the global label set (plan F12).
    staleTime: 30 * 60 * 1000,
  });
}

// ---------- mutations ----------

export function useUploadDocumentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      file: File;
      title?: string;
      description?: string;
      category?: string;
      visibility?: string;
      intakeRequestId?: string;
      caseId?: string;
    }) => {
      const formData = new FormData();
      formData.append('file', input.file);
      if (input.title) formData.append('title', input.title);
      if (input.description) formData.append('description', input.description);
      if (input.category) formData.append('category', input.category);
      if (input.visibility) formData.append('visibility', input.visibility);
      if (input.intakeRequestId) formData.append('intakeRequestId', input.intakeRequestId);
      if (input.caseId) formData.append('caseId', input.caseId);

      return apiFetch<any>('/documents/upload', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useUploadIntakeDocumentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { intakeId: string; file: File; title?: string }) => {
      const formData = new FormData();
      formData.append('file', input.file);
      if (input.title) formData.append('title', input.title);

      return apiFetch<any>(`/documents/intake/${input.intakeId}`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useUpdateDocumentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; title?: string; description?: string; category?: string }) =>
      apiJson<any>(`/documents/${id}`, 'PUT', data),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: documentKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useChangeDocumentStatusMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiJson<any>(`/documents/${id}/status`, 'PUT', { status }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: documentKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useChangeDocumentVisibilityMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, visibility }: { id: string; visibility: string }) =>
      apiJson<any>(`/documents/${id}/visibility`, 'PUT', { visibility }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: documentKeys.detail(vars.id) });
    },
  });
}

export function useAddDocumentVersionMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file, changeNote }: { id: string; file: File; changeNote?: string }) => {
      const formData = new FormData();
      formData.append('file', file);
      if (changeNote) formData.append('changeNote', changeNote);
      return apiFetch<any>(`/documents/${id}/versions`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: documentKeys.detail(vars.id) });
    },
  });
}

export function useAddLabelMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ documentId, labelId }: { documentId: string; labelId: string }) =>
      apiJson<any>(`/documents/${documentId}/labels`, 'POST', { labelId }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: documentKeys.detail(vars.documentId) });
    },
  });
}

export function useDeleteDocumentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiJson<any>(`/documents/${id}`, 'DELETE'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useLinkIntakeDocsToCaseMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ intakeRequestId, caseId }: { intakeRequestId: string; caseId: string }) =>
      apiJson<any>('/documents/link-to-case', 'POST', { intakeRequestId, caseId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

// ---------- label CRUD ----------

export function useCreateLabelMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; nameAr?: string; color?: string }) =>
      apiJson<any>('/document-labels', 'POST', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: documentKeys.labels });
    },
  });
}

export function useDeleteLabelMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiJson<any>(`/document-labels/${id}`, 'DELETE'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: documentKeys.labels });
    },
  });
}
