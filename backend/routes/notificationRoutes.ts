import express, { Request, RequestHandler, Response } from 'express';
import Fuse from 'fuse.js';
import { authMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { syncAdminSystemNotifications } from '../services/notificationService';
import { notificationCategory } from '../lib/notificationCategory';
import { NotificationType } from '@prisma/client';

export const notificationRoutes = express.Router();
const requireAuth: RequestHandler = (req, res, next) => {
  authMiddleware(req, res, next);
};

const requireAdmin: RequestHandler = (req, res, next) => {
  authMiddleware(req, res, () => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required',
      });
    }

    return next();
  });
};

function getSingleQueryValue(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

const SYSTEM_LOG_ACTIONS = new Set([
  'LOGIN',
  'LOGOUT',
  'DATA_CREATE',
  'DATA_UPDATE',
  'DATA_DELETE',
  'FILE_UPLOAD',
  'FILE_DELETE',
  'CONFIG_CHANGE',
  'EXPORT',
  'CASE_STATUS_CHANGE',
  'TASK_COMPLETION',
  'PERMISSION_CHANGE',
  'USER_ACCOUNT_CHANGE',
  'INTAKE_SUBMITTED',
  'INTAKE_ASSIGNED',
  'INTAKE_ACCEPTED',
  'INTAKE_REJECTED',
  'INTAKE_DEFERRED',
  'INTAKE_ESCALATED',
]);

const SYSTEM_LOG_RESOURCE_TYPES = new Set([
  'CASE',
  'TASK',
  'EMPLOYEE',
  'MANAGER',
  'CLIENT',
  'INVOICE',
  'DOCUMENT',
  'USER',
  'DEPARTMENT',
  'SYSTEM',
]);

const SYSTEM_LOG_STATUSES = new Set(['SUCCESS', 'FAILED', 'PARTIAL']);

interface ParsedSystemLogSearch {
  actions: string[];
  resourceTypes: string[];
  statuses: string[];
  users: string[];
  resourceIds: string[];
  generalTerms: string[];
}

function tokenizeSearchInput(input: string): string[] {
  const tokens: string[] = [];
  const matcher = /"([^"]+)"|'([^']+)'|(\S+)/g;

  for (const match of input.matchAll(matcher)) {
    const token = (match[1] || match[2] || match[3] || '').trim();

    if (token) {
      tokens.push(token);
    }
  }

  return tokens;
}

function normalizeEnumCandidate(value: string): string {
  return value
    .trim()
    .replace(/[\s-]+/g, '_')
    .toUpperCase();
}

function pushUnique(target: string[], value: string): void {
  if (!target.includes(value)) {
    target.push(value);
  }
}

function parseSystemLogSearch(value: string): ParsedSystemLogSearch {
  const parsed: ParsedSystemLogSearch = {
    actions: [],
    resourceTypes: [],
    statuses: [],
    users: [],
    resourceIds: [],
    generalTerms: [],
  };

  const tokens = tokenizeSearchInput(value);

  for (const token of tokens) {
    const separatorIndex = token.indexOf(':');

    if (separatorIndex <= 0) {
      pushUnique(parsed.generalTerms, token);
      continue;
    }

    const key = token.slice(0, separatorIndex).trim().toLowerCase();
    const rawValue = token.slice(separatorIndex + 1).trim();

    if (!rawValue) {
      continue;
    }

    const values = rawValue
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    if (values.length === 0) {
      continue;
    }

    if (key === 'action' || key === 'event') {
      for (const item of values) {
        const candidate = normalizeEnumCandidate(item);

        if (SYSTEM_LOG_ACTIONS.has(candidate)) {
          pushUnique(parsed.actions, candidate);
        }
      }

      continue;
    }

    if (key === 'type' || key === 'resource' || key === 'resourcetype') {
      for (const item of values) {
        const candidate = normalizeEnumCandidate(item);

        if (SYSTEM_LOG_RESOURCE_TYPES.has(candidate)) {
          pushUnique(parsed.resourceTypes, candidate);
        }
      }

      continue;
    }

    if (key === 'status') {
      for (const item of values) {
        const candidate = normalizeEnumCandidate(item);

        if (SYSTEM_LOG_STATUSES.has(candidate)) {
          pushUnique(parsed.statuses, candidate);
        }
      }

      continue;
    }

    if (key === 'user' || key === 'actor') {
      for (const item of values) {
        pushUnique(parsed.users, item);
      }

      continue;
    }

    if (key === 'id' || key === 'resourceid') {
      for (const item of values) {
        pushUnique(parsed.resourceIds, item);
      }

      continue;
    }

    pushUnique(parsed.generalTerms, token);
  }

  return parsed;
}

type FuzzyGroup = 'general' | 'user' | 'resourceId';

interface FuzzyLogDocument {
  id: string;
  action: string;
  resourceType: string;
  status: string;
  description: string;
  errorMessage: string;
  resourceId: string;
  userId: string;
  userName: string;
  userEmail: string;
  createdAtMs: number;
}

interface RankedLog {
  log: any;
  score: number;
  matchedTerms: number;
}

const FUSE_OPTIONS_GENERAL: Fuse.IFuseOptions<FuzzyLogDocument> = {
  includeScore: true,
  shouldSort: false,
  ignoreLocation: true,
  minMatchCharLength: 2,
  threshold: 0.42,
  keys: [
    { name: 'description', weight: 0.42 },
    { name: 'errorMessage', weight: 0.12 },
    { name: 'action', weight: 0.1 },
    { name: 'resourceType', weight: 0.08 },
    { name: 'status', weight: 0.06 },
    { name: 'resourceId', weight: 0.08 },
    { name: 'userId', weight: 0.05 },
    { name: 'userName', weight: 0.06 },
    { name: 'userEmail', weight: 0.03 },
  ],
};

const FUSE_OPTIONS_USER: Fuse.IFuseOptions<FuzzyLogDocument> = {
  includeScore: true,
  shouldSort: false,
  ignoreLocation: true,
  minMatchCharLength: 2,
  threshold: 0.4,
  keys: [
    { name: 'userName', weight: 0.65 },
    { name: 'userEmail', weight: 0.25 },
    { name: 'userId', weight: 0.1 },
  ],
};

const FUSE_OPTIONS_RESOURCE_ID: Fuse.IFuseOptions<FuzzyLogDocument> = {
  includeScore: true,
  shouldSort: false,
  ignoreLocation: true,
  minMatchCharLength: 2,
  threshold: 0.35,
  keys: [
    { name: 'resourceId', weight: 0.75 },
    { name: 'description', weight: 0.2 },
    { name: 'userId', weight: 0.05 },
  ],
};

function toFuzzyLogDocument(log: any): FuzzyLogDocument {
  return {
    id: String(log.id),
    action: String(log.action || ''),
    resourceType: String(log.resourceType || ''),
    status: String(log.status || ''),
    description: String(log.description || ''),
    errorMessage: String(log.errorMessage || ''),
    resourceId: String(log.resourceId || ''),
    userId: String(log.userId || ''),
    userName: String(log.user?.fullName || ''),
    userEmail: String(log.user?.email || ''),
    createdAtMs: new Date(log.createdAt).getTime() || 0,
  };
}

function fuzzySortAndPaginateLogs(
  logs: any[],
  parsedSearch: ParsedSystemLogSearch,
  skip: number,
  take: number
): { rows: any[]; total: number } {
  const documents = logs.map(toFuzzyLogDocument);
  const byId = new Map(logs.map((log) => [String(log.id), log]));

  const generalFuse = new Fuse(documents, FUSE_OPTIONS_GENERAL);
  const userFuse = new Fuse(documents, FUSE_OPTIONS_USER);
  const resourceIdFuse = new Fuse(documents, FUSE_OPTIONS_RESOURCE_ID);

  const fuzzyTerms: Array<{ term: string; group: FuzzyGroup }> = [];

  for (const term of parsedSearch.generalTerms) {
    const normalized = term.trim();
    if (normalized) fuzzyTerms.push({ term: normalized, group: 'general' });
  }

  for (const term of parsedSearch.users) {
    const normalized = term.trim();
    if (normalized) fuzzyTerms.push({ term: normalized, group: 'user' });
  }

  for (const term of parsedSearch.resourceIds) {
    const normalized = term.trim();
    if (normalized) fuzzyTerms.push({ term: normalized, group: 'resourceId' });
  }

  if (fuzzyTerms.length === 0) {
    return {
      rows: logs.slice(skip, skip + take),
      total: logs.length,
    };
  }

  const aggregated = new Map<
    string,
    {
      scoreTotal: number;
      matchedTermKeys: Set<string>;
    }
  >();

  const requiredTermKeys: string[] = [];

  for (const [index, fuzzyTerm] of fuzzyTerms.entries()) {
    const fuse =
      fuzzyTerm.group === 'user'
        ? userFuse
        : fuzzyTerm.group === 'resourceId'
          ? resourceIdFuse
          : generalFuse;

    const termKey = `${fuzzyTerm.group}:${index}:${fuzzyTerm.term.toLowerCase()}`;
    requiredTermKeys.push(termKey);

    const matches = fuse.search(fuzzyTerm.term, { limit: documents.length });
    const bestScoreByLogId = new Map<string, number>();

    for (const match of matches) {
      const logId = String(match.item.id);
      const score = typeof match.score === 'number' ? match.score : 0;
      const current = bestScoreByLogId.get(logId);

      if (current === undefined || score < current) {
        bestScoreByLogId.set(logId, score);
      }
    }

    if (bestScoreByLogId.size === 0) {
      return { rows: [], total: 0 };
    }

    for (const [logId, score] of bestScoreByLogId.entries()) {
      const entry = aggregated.get(logId) || {
        scoreTotal: 0,
        matchedTermKeys: new Set<string>(),
      };

      entry.scoreTotal += score;
      entry.matchedTermKeys.add(termKey);
      aggregated.set(logId, entry);
    }
  }

  const ranked: RankedLog[] = [];

  for (const [logId, entry] of aggregated.entries()) {
    if (entry.matchedTermKeys.size !== requiredTermKeys.length) {
      continue;
    }

    const source = byId.get(logId);
    if (!source) continue;

    ranked.push({
      log: source,
      score: entry.scoreTotal / requiredTermKeys.length,
      matchedTerms: entry.matchedTermKeys.size,
    });
  }

  ranked.sort((left, right) => {
    if (left.score !== right.score) {
      return left.score - right.score;
    }

    const leftTime = new Date(left.log.createdAt).getTime() || 0;
    const rightTime = new Date(right.log.createdAt).getTime() || 0;
    return rightTime - leftTime;
  });

  return {
    rows: ranked.slice(skip, skip + take).map((item) => item.log),
    total: ranked.length,
  };
}

// ============================================================================
// Get All Notifications for Current User
// ============================================================================
notificationRoutes.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const isReadQuery = getSingleQueryValue(req.query.isRead as string | string[] | undefined);
    const typeQuery = getSingleQueryValue(req.query.type as string | string[] | undefined);
    const limitQuery = getSingleQueryValue(req.query.limit as string | string[] | undefined);
    const userIdCandidate = req.user?.userId;
    const userId = typeof userIdCandidate === 'string' ? userIdCandidate : '';

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    if (req.user?.role === 'ADMIN') {
      await syncAdminSystemNotifications(userId);
    }

    const where: any = { userId };

    const isReadFilter = isReadQuery;
    const typeFilter = typeQuery;

    if (typeof isReadFilter === 'string') {
      where.isRead = isReadFilter === 'true';
    }

    if (typeof typeFilter === 'string' && typeFilter.trim()) {
      const normalizedType = typeFilter.trim().toUpperCase();
      const allowedTypes = new Set<NotificationType>([
        'DEADLINE',
        'OVERDUE',
        'MEETING',
        'CALL_FOLLOWUP',
        'CASE_UPDATE',
        'TASK_ASSIGNMENT',
        'APPROVAL_NEEDED',
        'MENTION',
        'SYSTEM_ALERT',
        'INVOICE_DUE',
      ]);

      if (allowedTypes.has(normalizedType as NotificationType)) {
        where.type = normalizedType as NotificationType;
      }
    }

    const limitFilter = limitQuery;
    const parsedLimit = Number.parseInt(String(limitFilter), 10);
    const safeLimit = Number.isNaN(parsedLimit)
      ? 50
      : Math.max(1, Math.min(parsedLimit, 200));

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: {
        createdAt: 'desc',
      },
      take: safeLimit,
    });

    // Attach the derived presentation category (no DB column).
    const withCategory = notifications.map((n) => ({
      ...n,
      category: notificationCategory(n.type),
    }));

    res.status(200).json({
      success: true,
      message: 'Notifications fetched successfully',
      data: withCategory,
    });
  } catch (error: any) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notifications',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Mark All Notifications as Read
// ============================================================================
notificationRoutes.put('/read-all', requireAuth, async (req: Request, res: Response) => {
  try {
    const userIdCandidate = req.user?.userId;
    const userId = typeof userIdCandidate === 'string' ? userIdCandidate : '';

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    const result = await prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    res.status(200).json({
      success: true,
      message: 'All notifications marked as read',
      data: {
        updatedCount: result.count,
      },
    });
  } catch (error: any) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update notifications',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Mark Notification as Read
// ============================================================================
notificationRoutes.put('/:id/read', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userIdCandidate = req.user?.userId;
    const userId = typeof userIdCandidate === 'string' ? userIdCandidate : '';

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized',
      });
    }

    const existing = await prisma.notification.findFirst({
      where: {
        id,
        userId,
      },
      select: { id: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    const notification = await prisma.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    res.status(200).json({
      success: true,
      message: 'Notification marked as read',
      data: notification,
    });
  } catch (error: any) {
    console.error('Error updating notification:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update notification',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get System Logs (Admin only)
// ============================================================================
export const systemLogsRoutes = express.Router();

systemLogsRoutes.get('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const actionFilter = getSingleQueryValue(req.query.action as string | string[] | undefined);
    const resourceTypeFilter = getSingleQueryValue(req.query.resourceType as string | string[] | undefined);
    const statusFilter = getSingleQueryValue(req.query.status as string | string[] | undefined);
    const userIdFilter = getSingleQueryValue(req.query.userId as string | string[] | undefined);
    const searchFilter = getSingleQueryValue(req.query.search as string | string[] | undefined);
    const fromFilter = getSingleQueryValue(req.query.from as string | string[] | undefined);
    const toFilter = getSingleQueryValue(req.query.to as string | string[] | undefined);
    const pageFilter = getSingleQueryValue(req.query.page as string | string[] | undefined);
    const limitFilter = getSingleQueryValue(req.query.limit as string | string[] | undefined);

    const safePage = Math.max(1, Number.parseInt(pageFilter || '1', 10) || 1);
    const safeLimit = Math.max(1, Math.min(200, Number.parseInt(limitFilter || '100', 10) || 100));
    const skip = (safePage - 1) * safeLimit;
    const searchTerm = (searchFilter || '').trim();

    const fromDate = fromFilter ? new Date(fromFilter) : null;
    const toDate = toFilter ? new Date(toFilter) : null;

    if (fromDate && Number.isNaN(fromDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid from date filter',
      });
    }

    if (toDate && Number.isNaN(toDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid to date filter',
      });
    }

    const where: any = {};
    if (actionFilter) where.action = normalizeEnumCandidate(actionFilter);
    if (resourceTypeFilter) where.resourceType = normalizeEnumCandidate(resourceTypeFilter);
    if (statusFilter) where.status = normalizeEnumCandidate(statusFilter);
    if (userIdFilter) where.userId = userIdFilter;

    if (fromDate || toDate) {
      where.createdAt = {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      };
    }

    if (searchTerm) {
      const parsedSearch = parseSystemLogSearch(searchTerm);
      const andClauses: any[] = [];

      if (parsedSearch.actions.length > 0) {
        andClauses.push({
          action: {
            in: parsedSearch.actions,
          },
        });
      }

      if (parsedSearch.resourceTypes.length > 0) {
        andClauses.push({
          resourceType: {
            in: parsedSearch.resourceTypes,
          },
        });
      }

      if (parsedSearch.statuses.length > 0) {
        andClauses.push({
          status: {
            in: parsedSearch.statuses,
          },
        });
      }

      for (const userTerm of parsedSearch.users) {
        andClauses.push({
          OR: [
            {
              user: {
                is: {
                  fullName: {
                    contains: userTerm,
                    mode: 'insensitive',
                  },
                },
              },
            },
            {
              user: {
                is: {
                  email: {
                    contains: userTerm,
                    mode: 'insensitive',
                  },
                },
              },
            },
            {
              userId: {
                contains: userTerm,
                mode: 'insensitive',
              },
            },
          ],
        });
      }

      for (const resourceIdTerm of parsedSearch.resourceIds) {
        andClauses.push({
          resourceId: {
            contains: resourceIdTerm,
            mode: 'insensitive',
          },
        });
      }

      for (const term of parsedSearch.generalTerms) {
        const normalizedEnumTerm = normalizeEnumCandidate(term);
        const generalTermConditions: any[] = [
          {
            description: {
              contains: term,
              mode: 'insensitive',
            },
          },
          {
            errorMessage: {
              contains: term,
              mode: 'insensitive',
            },
          },
          {
            resourceId: {
              contains: term,
              mode: 'insensitive',
            },
          },
          {
            userId: {
              contains: term,
              mode: 'insensitive',
            },
          },
          {
            user: {
              is: {
                fullName: {
                  contains: term,
                  mode: 'insensitive',
                },
              },
            },
          },
          {
            user: {
              is: {
                email: {
                  contains: term,
                  mode: 'insensitive',
                },
              },
            },
          },
        ];

        if (SYSTEM_LOG_ACTIONS.has(normalizedEnumTerm)) {
          generalTermConditions.push({ action: normalizedEnumTerm });
        }

        if (SYSTEM_LOG_RESOURCE_TYPES.has(normalizedEnumTerm)) {
          generalTermConditions.push({ resourceType: normalizedEnumTerm });
        }

        if (SYSTEM_LOG_STATUSES.has(normalizedEnumTerm)) {
          generalTermConditions.push({ status: normalizedEnumTerm });
        }

        andClauses.push({ OR: generalTermConditions });
      }

      if (andClauses.length > 0) {
        where.AND = [...(where.AND || []), ...andClauses];
      }

      const fuzzyTermCount =
        parsedSearch.generalTerms.length +
        parsedSearch.users.length +
        parsedSearch.resourceIds.length;

      if (fuzzyTermCount > 0) {
        const candidateLimit = Math.max(1000, Math.min(5000, safeLimit * 100));

        const candidates = await prisma.systemLog.findMany({
          where,
          include: {
            user: {
              select: {
                fullName: true,
                email: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: candidateLimit,
        });

        const ranked = fuzzySortAndPaginateLogs(
          candidates,
          parsedSearch,
          skip,
          safeLimit
        );

        return res.status(200).json({
          success: true,
          message: 'System logs fetched successfully',
          data: ranked.rows,
          pagination: {
            page: safePage,
            limit: safeLimit,
            total: ranked.total,
            totalPages: Math.max(1, Math.ceil(ranked.total / safeLimit)),
          },
        });
      }
    }

    const [logs, total] = await prisma.$transaction([
      prisma.systemLog.findMany({
        where,
        include: {
          user: {
            select: {
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: safeLimit,
      }),
      prisma.systemLog.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      message: 'System logs fetched successfully',
      data: logs,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    });
  } catch (error: any) {
    console.error('Error fetching system logs:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch system logs',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get System Log Statistics (Admin only)
// ============================================================================
systemLogsRoutes.get('/stats', requireAdmin, async (req: Request, res: Response) => {
  try {
    const stats = await prisma.systemLog.groupBy({
      by: ['action', 'status'],
      _count: {
        id: true,
      },
    });

    res.status(200).json({
      success: true,
      message: 'System log statistics fetched successfully',
      data: stats,
    });
  } catch (error: any) {
    console.error('Error fetching system log stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch system log statistics',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
