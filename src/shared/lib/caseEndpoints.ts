type AppRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';

type StoredAuthUser = {
  role?: string;
};

function readStoredRole(): AppRole | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = localStorage.getItem('auth_user');
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as StoredAuthUser;
    if (
      parsed.role === 'ADMIN' ||
      parsed.role === 'MANAGER' ||
      parsed.role === 'EMPLOYEE' ||
      parsed.role === 'CLIENT'
    ) {
      return parsed.role;
    }
  } catch {
    return null;
  }

  return null;
}

export function getCaseCollectionPath(roleOverride?: AppRole | null): string {
  const role = roleOverride ?? readStoredRole();

  switch (role) {
    case 'ADMIN':
      return '/admin/cases';
    case 'MANAGER':
      return '/manager/cases';
    case 'EMPLOYEE':
      return '/employee/cases';
    default:
      return '/cases';
  }
}

export function getCaseDetailPath(
  id: string,
  roleOverride?: AppRole | null
): string {
  return `${getCaseCollectionPath(roleOverride)}/${id}`;
}
