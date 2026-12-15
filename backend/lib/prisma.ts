// ============================================================================
// Prisma Client Singleton
// ============================================================================
// This file ensures that only one instance of Prisma Client is used
// across the application to avoid connection pool exhaustion.

import {
  Prisma,
  PrismaClient,
  ResourceType,
  SystemLogAction,
} from '@prisma/client';
import { getRequestContext, withAuditDisabled } from './requestContext';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

const AUDITED_PRISMA_ACTIONS = new Set([
  'create',
  'createMany',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
]);

const AUDITED_MODELS = new Set([
  'User',
  'IntakeRequest',
  'Manager',
  'Team',
  'Employee',
  'Client',
  'Case',
  'CaseAssignment',
  'CaseDocument',
  'CaseTimeline',
  'CaseMessage',
  'Task',
  'TaskAttachment',
  'Attendance',
  'Invoice',
  'InvoiceItem',
  'Payment',
  'Notification',
  'Department',
  'UserSettings',
  'PasswordReset',
  'Court',
]);

const MODEL_RESOURCE_TYPE_MAP: Record<string, ResourceType> = {
  User: 'USER',
  UserSettings: 'USER',
  PasswordReset: 'USER',
  Manager: 'MANAGER',
  Employee: 'EMPLOYEE',
  Attendance: 'EMPLOYEE',
  Client: 'CLIENT',
  Case: 'CASE',
  IntakeRequest: 'CASE',
  CaseAssignment: 'CASE',
  CaseTimeline: 'CASE',
  CaseMessage: 'CASE',
  Task: 'TASK',
  TaskAttachment: 'TASK',
  CaseDocument: 'DOCUMENT',
  Invoice: 'INVOICE',
  InvoiceItem: 'INVOICE',
  Payment: 'INVOICE',
  Department: 'DEPARTMENT',
  Team: 'DEPARTMENT',
};

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'authorization',
  'otp',
  'secret',
  'resetToken',
  'hashedPassword',
]);

function lowerFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function modelToResourceType(model?: string): ResourceType {
  if (!model) return 'SYSTEM';
  return MODEL_RESOURCE_TYPE_MAP[model] || 'SYSTEM';
}

function sanitizeForAudit(value: any, depth = 0): any {
  if (value === null) {
    return null;
  }

  if (value === undefined) {
    return null;
  }

  if (depth > 4) {
    return '[depth-limited]';
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'number' && !Number.isFinite(value)) {
    return String(value);
  }

  if (typeof value === 'function') {
    return '[function]';
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Prisma.Decimal) {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeForAudit(item, depth + 1));
  }

  if (typeof value === 'object') {
    if (typeof (value as { toJSON?: () => unknown }).toJSON === 'function') {
      try {
        const jsonValue = (value as { toJSON: () => unknown }).toJSON();
        if (jsonValue !== value) {
          return sanitizeForAudit(jsonValue, depth + 1);
        }
      } catch {
        // Continue with object traversal fallback.
      }
    }

    const result: Record<string, any> = {};

    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key)) {
        result[key] = '[redacted]';
        continue;
      }

      const sanitizedItem = sanitizeForAudit(item, depth + 1);
      if (sanitizedItem !== undefined) {
        result[key] = sanitizedItem;
      }
    }

    return result;
  }

  if (typeof value === 'string' && value.length > 1200) {
    return `${value.slice(0, 1200)}...[truncated]`;
  }

  return value;
}

function resolveResourceId(
  args: any,
  before: any,
  after: any
): string | null {
  if (after && typeof after === 'object' && !Array.isArray(after) && typeof after.id === 'string') {
    return after.id;
  }

  if (before && typeof before === 'object' && typeof before.id === 'string') {
    return before.id;
  }

  const whereId = args?.where?.id;
  if (typeof whereId === 'string') {
    return whereId;
  }

  return null;
}

function resolveAction(
  model: string,
  prismaAction: string,
  before: any,
  after: any
): SystemLogAction {
  if (model === 'Task' && (prismaAction === 'update' || prismaAction === 'upsert')) {
    const previousStatus = before?.status;
    const currentStatus = after?.status;

    if (previousStatus !== 'COMPLETED' && currentStatus === 'COMPLETED') {
      return 'TASK_COMPLETION';
    }
  }

  if (model === 'Case' && (prismaAction === 'update' || prismaAction === 'upsert')) {
    const previousStatus = before?.status;
    const currentStatus = after?.status;

    if (previousStatus && currentStatus && previousStatus !== currentStatus) {
      return 'CASE_STATUS_CHANGE';
    }
  }

  if (model === 'User' && (prismaAction === 'update' || prismaAction === 'upsert')) {
    if (before?.role !== after?.role || before?.isActive !== after?.isActive) {
      return 'USER_ACCOUNT_CHANGE';
    }
  }

  switch (prismaAction) {
    case 'create':
    case 'createMany':
      return 'DATA_CREATE';
    case 'update':
    case 'updateMany':
    case 'upsert':
      return 'DATA_UPDATE';
    case 'delete':
    case 'deleteMany':
      return 'DATA_DELETE';
    default:
      return 'CONFIG_CHANGE';
  }
}

function resolveDescription(
  model: string,
  prismaAction: string,
  resourceId: string | null
): string {
  const context = getRequestContext();
  const actor = context?.userEmail || context?.userId || 'System';

  const actionLabelMap: Record<string, string> = {
    create: 'created',
    createMany: 'created records in',
    update: 'updated',
    updateMany: 'updated records in',
    upsert: 'upserted',
    delete: 'deleted',
    deleteMany: 'deleted records in',
  };

  const verb = actionLabelMap[prismaAction] || 'changed';
  const target = resourceId ? `${model} (${resourceId})` : model;

  return `${actor} ${verb} ${target}`;
}

async function fetchBeforeState(
  client: PrismaClient,
  model: string,
  prismaAction: string,
  args: any
): Promise<any> {
  if (!['update', 'delete', 'upsert'].includes(prismaAction)) {
    return null;
  }

  const where = args?.where;
  if (!where) {
    return null;
  }

  const delegateName = lowerFirst(model);
  const delegate = (client as any)[delegateName];

  if (!delegate) {
    return null;
  }

  try {
    return await withAuditDisabled(async () => {
      if (typeof delegate.findUnique === 'function') {
        return delegate.findUnique({ where });
      }

      if (typeof delegate.findFirst === 'function') {
        return delegate.findFirst({ where });
      }

      return null;
    });
  } catch {
    return null;
  }
}

async function persistAuditLog(
  client: PrismaClient,
  payload: {
    action: SystemLogAction;
    resourceType: ResourceType;
    resourceId: string | null;
    description: string;
    status: 'SUCCESS' | 'FAILED';
    errorMessage?: string | null;
    changes: Prisma.JsonValue;
  }
) {
  const context = getRequestContext();

  await withAuditDisabled(async () => {
    await client.systemLog.create({
      data: {
        action: payload.action,
        resourceType: payload.resourceType,
        resourceId: payload.resourceId,
        description: payload.description,
        status: payload.status,
        errorMessage: payload.errorMessage || null,
        changes: payload.changes,
        userId: context?.userId || null,
        ipAddress: context?.ipAddress || null,
        userAgent: context?.userAgent || null,
      },
    });
  });
}

function createAuditedClient(baseClient: PrismaClient): PrismaClient {
  const auditedClient = baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const prismaAction = operation;
          const requestContext = getRequestContext();

          if (!model || !AUDITED_PRISMA_ACTIONS.has(prismaAction) || !AUDITED_MODELS.has(model)) {
            return query(args);
          }

          if (requestContext?.auditDisabled) {
            return query(args);
          }

          const before = await fetchBeforeState(baseClient, model, prismaAction, args);

          try {
            const result = await query(args);

            const resourceId = resolveResourceId(args, before, result);
            const action = resolveAction(model, prismaAction, before, result);

            const changes = sanitizeForAudit({
              model,
              action: prismaAction,
              where: args?.where,
              data: args?.data,
              before,
              after: result,
            });

            await persistAuditLog(baseClient, {
              action,
              resourceType: modelToResourceType(model),
              resourceId,
              description: resolveDescription(model, prismaAction, resourceId),
              status: 'SUCCESS',
              changes,
            });

            return result;
          } catch (error: any) {
            const resourceId = resolveResourceId(args, before, null);
            const action = resolveAction(model, prismaAction, before, null);

            try {
              await persistAuditLog(baseClient, {
                action,
                resourceType: modelToResourceType(model),
                resourceId,
                description: `Failed ${prismaAction} on ${model}`,
                status: 'FAILED',
                errorMessage: error?.message || 'Unknown error',
                changes: sanitizeForAudit({
                  model,
                  action: prismaAction,
                  where: args?.where,
                  data: args?.data,
                  before,
                }),
              });
            } catch (auditError) {
              console.error('[PrismaAudit] Failed to persist failure audit log:', auditError);
            }

            throw error;
          }
        },
      },
    },
  });

  return auditedClient as unknown as PrismaClient;
}

function createPrismaClient(): PrismaClient {
  const baseClient = new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['error'],
  });

  return createAuditedClient(baseClient);
}

export const prisma =
  globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// ============================================================================
// Graceful Shutdown
// ============================================================================
process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

export default prisma;
