/**
 * Resolve a notification's stored actionUrl into a path the CURRENT user can
 * actually open.
 *
 * Notifications are created from many backend call sites, and some store an
 * actionUrl scoped to the wrong role namespace (e.g. an admin `/dashboard/...`
 * path delivered to an employee, or an inverted client/employee mapping). Each
 * role's routes live under a fixed base:
 *   ADMIN → /dashboard   MANAGER → /manager   EMPLOYEE → /workspace   CLIENT → /portal
 *
 * We keep the resource portion of the path (e.g. `/cases/123`) and swap the
 * leading role base to match the viewer, so clicking a notification always
 * lands on the viewer's own version of that page.
 */

type Role = 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'CLIENT';

const ROLE_BASE: Record<Role, string> = {
  ADMIN: '/dashboard',
  MANAGER: '/manager',
  EMPLOYEE: '/workspace',
  CLIENT: '/portal',
};

const KNOWN_BASES = ['/dashboard', '/manager', '/workspace', '/portal'];

export function resolveNotificationPath(
  actionUrl: string | null | undefined,
  role: string | null | undefined
): string | null {
  if (!actionUrl) return null;

  // Accept absolute URLs (email links) by keeping just the pathname.
  let path = actionUrl.trim();
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  if (!path.startsWith('/')) path = `/${path}`;

  const base = role ? ROLE_BASE[role as Role] : undefined;
  if (!base) return path; // unknown role → navigate to the stored path as-is

  // Strip a leading role base if present; keep the remainder (the resource path).
  let remainder = path;
  for (const b of KNOWN_BASES) {
    if (path === b || path.startsWith(`${b}/`)) {
      remainder = path.slice(b.length) || '/';
      break;
    }
  }

  let resolved = remainder === '/' ? base : `${base}${remainder}`;

  // Role-specific route-shape fixes (sub-paths that differ between namespaces).
  if (role === 'EMPLOYEE') {
    // Employee task detail route is singular: /workspace/task/:id (list is /tasks).
    resolved = resolved.replace(/^\/workspace\/tasks\/([^/]+)$/, '/workspace/task/$1');
  }
  if (role === 'CLIENT') {
    // Client intake list route is /portal/my-intakes.
    resolved = resolved.replace(/^\/portal\/intakes(\/.*)?$/, '/portal/my-intakes');
    // Clients have no task pages — fall back to the case if we can, else home.
    resolved = resolved.replace(/^\/portal\/tasks?(\/.*)?$/, '/portal');
  }

  return resolved;
}
