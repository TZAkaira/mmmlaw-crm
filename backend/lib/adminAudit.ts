// AUDIT-1: audit trail for admin CRUD on staff (managers/employees). Best-effort —
// never blocks or fails the underlying mutation. Reuses the existing AuditLog shape.
import { prisma } from './prisma';

export async function auditAdminAction(
  action: string,
  entityType: 'MANAGER' | 'EMPLOYEE',
  entityId: string,
  performedById: string | undefined,
  details?: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        entityType,
        entityId,
        performedById: performedById || null,
        details: details ? JSON.stringify(details) : undefined,
        timestamp: new Date(),
      },
    });
  } catch (err: any) {
    console.error('[adminAudit] failed:', err?.message);
  }
}
