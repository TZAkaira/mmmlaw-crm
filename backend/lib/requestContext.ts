import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContext {
  requestId: string;
  method: string;
  path: string;
  startedAt: number;
  ipAddress?: string | null;
  userAgent?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  userRole?: string | null;
  auditDisabled?: boolean;
}

const requestContextStorage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(
  context: RequestContext,
  callback: () => T
): T {
  return requestContextStorage.run(context, callback);
}

export function getRequestContext(): RequestContext | undefined {
  return requestContextStorage.getStore();
}

export function updateRequestContext(partial: Partial<RequestContext>): void {
  const activeContext = requestContextStorage.getStore();

  if (!activeContext) return;

  Object.assign(activeContext, partial);
}

export async function withAuditDisabled<T>(callback: () => Promise<T>): Promise<T> {
  const activeContext = requestContextStorage.getStore();

  if (!activeContext) {
    return callback();
  }

  const previousValue = activeContext.auditDisabled === true;
  activeContext.auditDisabled = true;

  try {
    return await callback();
  } finally {
    activeContext.auditDisabled = previousValue;
  }
}
