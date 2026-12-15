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

export const poaKeys = {
  all: ['poa'] as const,
  list: (filters?: Record<string, any>) => [...poaKeys.all, 'list', filters] as const,
  detail: (id: string) => [...poaKeys.all, 'detail', id] as const,
  stats: (filters?: Record<string, any>) => [...poaKeys.all, 'stats', filters] as const,
};

export function usePOAs(filters?: { caseId?: string; status?: string }) {
  const params = new URLSearchParams();
  if (filters?.caseId) params.set('caseId', filters.caseId);
  if (filters?.status) params.set('status', filters.status);
  const query = params.toString();

  return useQuery({
    queryKey: poaKeys.list(filters),
    queryFn: () => apiFetch<any>(`/poa${query ? `?${query}` : ''}`),
  });
}

// Status counts within the caller's role scope, for the POA Tracker tabs.
export function usePOAStats(filters?: { caseId?: string }) {
  const params = new URLSearchParams();
  if (filters?.caseId) params.set('caseId', filters.caseId);
  const query = params.toString();

  return useQuery({
    queryKey: poaKeys.stats(filters),
    queryFn: () => apiFetch<{ success: boolean; data: Record<string, number> }>(
      `/poa/stats${query ? `?${query}` : ''}`,
    ),
  });
}

export function usePOADetail(id: string) {
  return useQuery({
    queryKey: poaKeys.detail(id),
    queryFn: () => apiFetch<any>(`/poa/${id}`),
    enabled: !!id,
  });
}

export function useCreatePOAMutation() {
  const qc = useQueryClient();
  return useMutation({
    // principal/agent are optional — resolved server-side from the case. An
    // optional unsigned-POA file is sent as multipart so the client can sign it.
    mutationFn: (data: {
      caseId: string;
      poaType: string;
      poaTypeAr?: string;
      scope: string;
      principalId?: string;
      agentId?: string;
      expiresAt?: string;
      file?: File;
    }) => {
      const fd = new FormData();
      fd.append('caseId', data.caseId);
      fd.append('poaType', data.poaType);
      fd.append('scope', data.scope);
      if (data.poaTypeAr) fd.append('poaTypeAr', data.poaTypeAr);
      if (data.principalId) fd.append('principalId', data.principalId);
      if (data.agentId) fd.append('agentId', data.agentId);
      if (data.expiresAt) fd.append('expiresAt', data.expiresAt);
      if (data.file) fd.append('file', data.file);
      return apiFetch<any>('/poa', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}

export function useUpdatePOAMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: {
      id: string;
      poaType?: string;
      scope?: string;
      najizReferenceNumber?: string;
      najizCaseNumber?: string;
      najizNotes?: string;
      expiresAt?: string;
    }) => apiJson<any>(`/poa/${id}`, 'PUT', data),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: poaKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}

export function useSendPOAToClientMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiJson<any>(`/poa/${id}/send-to-client`, 'POST'),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: poaKeys.detail(id) });
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}

export function useClientUploadPOAMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ poaId, file }: { poaId: string; file: File }) => {
      const formData = new FormData();
      formData.append('file', file);
      return apiFetch<any>(`/poa/${poaId}/client-upload`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}

// Simulated e-sign (demo): staff triggers PENDING_CLIENT -> CLIENT_UPLOADED.
export function useSimulateSignatureMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiJson<any>(`/poa/${id}/simulate-signature`, 'POST'),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: poaKeys.detail(id) });
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}

export function useApprovePOAMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, najizReferenceNumber, najizCaseNumber }: {
      id: string;
      najizReferenceNumber?: string;
      najizCaseNumber?: string;
    }) => apiJson<any>(`/poa/${id}/approve`, 'POST', { najizReferenceNumber, najizCaseNumber }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: poaKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}

export function useRevokePOAMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiJson<any>(`/poa/${id}/revoke`, 'POST', { reason }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: poaKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: poaKeys.all });
    },
  });
}
