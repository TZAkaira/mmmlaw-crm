// Get API base URL from environment or detect dynamically
const getApiBaseUrl = (): string => {
  const configured = (import.meta.env.VITE_API_URL || '').trim();

  if (!configured) {
    // Use relative path - works with local Vite proxy and same-origin deployments.
    return '/api';
  }

  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
};

export const API_BASE_URL = getApiBaseUrl();

export interface SignupPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string; // Added confirmPassword to the payload
  // ✅ role is hardcoded to CLIENT on backend - no need to send
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data?: {
    user: {
      id: string;
      email: string;
      fullName: string;
      role: string;
      createdAt?: string;
    };
    token: string;
  };
}

export interface EmployeeProfileResponse {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  jobTitle: string;
  department: string;
  managerId: string | null;
  managerName: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface ManagerProfileResponse {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  department: string;
  teamSize: number;
  team: Array<{
    id: string;
    jobTitle: string;
    department: string;
  }>;
  isActive: boolean;
  createdAt: string;
}

export const authAPI = {
  signup: async (payload: SignupPayload): Promise<AuthResponse> => {
    const response = await fetch(`${API_BASE_URL}/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data: AuthResponse = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Signup failed');
    }

    return data;
  },

  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data: AuthResponse = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Login failed');
    }

    return data;
  },

  adminLogin: async (payload: LoginPayload): Promise<AuthResponse> => {
    const response = await fetch(`${API_BASE_URL}/auth/admin-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data: AuthResponse = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Admin login failed');
    }

    return data;
  },

  verifyToken: async (token: string): Promise<AuthResponse> => {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (networkErr) {
      // Network error / aborted fetch / server unreachable — NOT an auth failure.
      // Flag it so callers keep the session instead of logging the user out (BUG-1).
      const e: any = new Error('Network error during token verification');
      e.isNetworkError = true;
      throw e;
    }

    const data: AuthResponse = await response.json().catch(() => ({} as AuthResponse));

    if (!response.ok) {
      // Carry the HTTP status so callers can distinguish a real 401/403 (invalid /
      // expired token → log out) from a transient 5xx (keep the session).
      const e: any = new Error(data?.message || 'Token verification failed');
      e.status = response.status;
      throw e;
    }

    return data;
  },

  logout: async (token: string): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Logout failed');
    }

    return data;
  },

  forgotPassword: async (email: string): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to request password reset');
    }

    return data;
  },

  verifyOTP: async (email: string, otp: string): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, otp }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'OTP verification failed');
    }

    return data;
  },

  resetPassword: async (
    email: string,
    otp: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<{ success: boolean; message: string }> => {
    const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, otp, newPassword, confirmPassword }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Password reset failed');
    }

    return data;
  },
};

export const storageUtils = {
  setToken: (token: string) => {
    localStorage.setItem('auth_token', token);
  },

  getToken: () => {
    return localStorage.getItem('auth_token');
  },

  setUser: (user: any) => {
    localStorage.setItem('auth_user', JSON.stringify(user));
  },

  getUser: () => {
    const user = localStorage.getItem('auth_user');
    return user ? JSON.parse(user) : null;
  },

  clearAuth: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
  },
};

// ============================================================================
// Employee API - CRUD operations for employees
// ============================================================================
export const employeeAPI = {
  fetchAll: async (token: string) => {
    const response = await fetch(`${API_BASE_URL}/employees`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to fetch employees');
    }

    return data.data || [];
  },

  fetchById: async (id: string, token: string): Promise<EmployeeProfileResponse> => {
    const response = await fetch(`${API_BASE_URL}/employees/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to fetch employee');
    }

    return data.data;
  },

  create: async (payload: {
    fullName: string;
    email: string;
    phone: string;
    jobTitle: string;
    department: string;
    managerId: string;
  }, token: string) => {
    const response = await fetch(`${API_BASE_URL}/employees`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to create employee');
    }

    return data.data;
  },

  update: async (id: string, payload: any, token: string) => {
    const response = await fetch(`${API_BASE_URL}/employees/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to update employee');
    }

    return data.data;
  },

  delete: async (id: string, token: string) => {
    const response = await fetch(`${API_BASE_URL}/employees/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to delete employee');
    }

    return data;
  },

  recover: async (id: string, token: string) => {
    const response = await fetch(`${API_BASE_URL}/employees/${id}/recover`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to recover employee account');
    }

    return data;
  },

  enable: async (id: string, token: string) => {
    const response = await fetch(`${API_BASE_URL}/employees/${id}/enable`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to enable employee account');
    }

    return data;
  },
};

// ============================================================================
// Manager API - Full CRUD operations
// ============================================================================
export const managerAPI = {
  fetchAll: async (token: string) => {
    const response = await fetch(`${API_BASE_URL}/managers`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to fetch managers');
    }

    return data.data || [];
  },

  fetchById: async (id: string, token: string): Promise<ManagerProfileResponse> => {
    const response = await fetch(`${API_BASE_URL}/managers/${id}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to fetch manager');
    }

    return data.data;
  },

  create: async (payload: {
    fullName: string;
    email: string;
    phone?: string;
    department: string;
  }, token: string) => {
    const response = await fetch(`${API_BASE_URL}/managers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to create manager');
    }

    return data.data;
  },

  update: async (id: string, payload: any, token: string) => {
    const response = await fetch(`${API_BASE_URL}/managers/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to update manager');
    }

    return data.data;
  },

  delete: async (id: string, token: string) => {
    const response = await fetch(`${API_BASE_URL}/managers/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to delete manager');
    }

    return data;
  },

  recover: async (id: string, token: string) => {
    const response = await fetch(`${API_BASE_URL}/managers/${id}/recover`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to recover manager account');
    }

    return data;
  },

  enable: async (id: string, token: string) => {
    const response = await fetch(`${API_BASE_URL}/managers/${id}/enable`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to enable manager account');
    }

    return data;
  },
};
