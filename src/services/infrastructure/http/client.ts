/**
 * API Client Service
 * 
 * Centralized HTTP client for all API requests.
 * Handles authentication, error handling, and request/response interceptors.
 */

const getApiBaseUrl = (): string => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();

  if (!configured) {
    return '/api';
  }

  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
};

const API_BASE_URL = getApiBaseUrl();

export type FetchOptions = {
  headers?: Record<string, string>;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: any;
};

/**
 * Make HTTP requests with automatic authentication
 */
export async function apiClient<T>(url: string, options?: FetchOptions): Promise<T> {
  const token = localStorage.getItem('auth_token');
  console.log(`[HTTP Client] ${options?.method || 'GET'} ${url}?token=${token ? 'present' : 'missing'}`);
  
  const response = await fetch(`${API_BASE_URL}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      message: response.statusText,
    }));
    throw new Error(error.message || `HTTP Error: ${response.status}`);
  }

  return response.json();
}

/**
 * Get request
 */
export function get<T>(url: string, options?: FetchOptions) {
  return apiClient<T>(url, { ...options, method: 'GET' });
}

/**
 * Post request
 */
export function post<T>(url: string, body?: any, options?: FetchOptions) {
  return apiClient<T>(url, {
    ...options,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}

/**
 * Put request
 */
export function put<T>(url: string, body?: any, options?: FetchOptions) {
  return apiClient<T>(url, {
    ...options,
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}

/**
 * Delete request
 */
export function del<T>(url: string, options?: FetchOptions) {
  return apiClient<T>(url, { ...options, method: 'DELETE' });
}

/**
 * Patch request
 */
export function patch<T>(url: string, body?: any, options?: FetchOptions) {
  return apiClient<T>(url, {
    ...options,
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}
