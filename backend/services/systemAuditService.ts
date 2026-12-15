import {
  Prisma,
  ResourceType,
  SystemLogAction,
  SystemLogStatus,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getRequestContext, withAuditDisabled } from '../lib/requestContext';

interface RecordSystemEventInput {
  action: SystemLogAction;
  resourceType: ResourceType;
  resourceId?: string | null;
  description: string;
  status?: SystemLogStatus;
  errorMessage?: string | null;
  changes?: Prisma.JsonValue | null;
  userId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function recordSystemEvent(input: RecordSystemEventInput): Promise<void> {
  const requestContext = getRequestContext();

  await withAuditDisabled(async () => {
    await prisma.systemLog.create({
      data: {
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId || null,
        description: input.description,
        status: input.status || 'SUCCESS',
        errorMessage: input.errorMessage || null,
        changes: input.changes === undefined ? undefined : input.changes,
        userId: input.userId !== undefined ? input.userId : requestContext?.userId || null,
        ipAddress:
          input.ipAddress !== undefined
            ? input.ipAddress
            : requestContext?.ipAddress || null,
        userAgent:
          input.userAgent !== undefined
            ? input.userAgent
            : requestContext?.userAgent || null,
      },
    });
  });
}

export async function recordSystemEventSafe(
  input: RecordSystemEventInput
): Promise<void> {
  try {
    await recordSystemEvent(input);
  } catch (error) {
    console.error('[SystemAudit] Failed to record system event:', error);
  }
}
