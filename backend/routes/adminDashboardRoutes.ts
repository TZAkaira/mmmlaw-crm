import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';

export const adminDashboardRoutes = express.Router();

type ActivityType = 'login' | 'task' | 'case' | 'document' | 'overdue';

const ACTIVE_CASE_STATUSES = ['PENDING', 'ACTIVE', 'UNDER_REVIEW', 'DELAYED'] as const;
const ACTIVE_TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'DELAYED'] as const;

function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(value: Date, days: number): Date {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function formatRelativeTime(value: Date): string {
  const diffMs = Date.now() - value.getTime();
  const minutes = Math.floor(diffMs / (1000 * 60));

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;

  return value.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function toActivityType(action: string, resourceType: string): ActivityType {
  if (action === 'LOGIN' || action === 'LOGOUT') return 'login';
  if (resourceType === 'TASK' || action === 'TASK_COMPLETION') return 'task';
  if (resourceType === 'CASE' || action === 'CASE_STATUS_CHANGE') return 'case';
  if (resourceType === 'DOCUMENT' || action.startsWith('FILE_')) return 'document';
  if (action === 'DATA_DELETE' || action === 'INTAKE_ESCALATED') return 'overdue';
  return 'case';
}

function trendLabel(delta: number): number {
  return Number.isFinite(delta) ? delta : 0;
}

const protectedRoute = (req: Request, res: Response, next: NextFunction) => {
  authMiddleware(req, res, () => {
    adminMiddleware(req, res, next);
  });
};

adminDashboardRoutes.get('/', protectedRoute, async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStart = startOfDay(now);
    const tomorrowStart = addDays(todayStart, 1);

    const yesterdayStart = addDays(todayStart, -1);

    const sevenDaysAgo = addDays(todayStart, -7);
    const fourteenDaysAgo = addDays(todayStart, -14);

    const dailyStart = addDays(todayStart, -6);
    const weeklyStart = addDays(todayStart, -28);

    const onlineSince = new Date(now.getTime() - 30 * 60 * 1000);

    const [
      totalManagers,
      totalEmployees,
      activeCases,
      activeTasks,
      tasksCompletedToday,
      employeesOnline,
      managersCreatedLast7,
      managersCreatedPrev7,
      employeesCreatedLast7,
      employeesCreatedPrev7,
      casesCreatedLast7,
      casesCreatedPrev7,
      tasksCreatedLast7,
      tasksCreatedPrev7,
      tasksCompletedYesterday,
      employeeLoginsToday,
      employeeLoginsYesterday,
      caseStatusCounts,
      recentTasks,
      recentLogs,
    ] = await Promise.all([
      prisma.manager.count(),
      prisma.employee.count(),
      prisma.case.count({
        where: {
          deletedAt: null,
          status: { in: [...ACTIVE_CASE_STATUSES] },
        },
      }),
      prisma.task.count({
        where: {
          deletedAt: null,
          status: { in: [...ACTIVE_TASK_STATUSES] },
        },
      }),
      prisma.task.count({
        where: {
          deletedAt: null,
          status: 'COMPLETED',
          completedDate: {
            gte: todayStart,
            lt: tomorrowStart,
          },
        },
      }),
      prisma.user.count({
        where: {
          role: 'EMPLOYEE',
          isActive: true,
          lastLogin: { gte: onlineSince },
          OR: [{ lastLogout: null }, { lastLogout: { lt: prisma.user.fields.lastLogin } }],
        },
      }),
      prisma.manager.count({
        where: {
          createdAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.manager.count({
        where: {
          createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo },
        },
      }),
      prisma.employee.count({
        where: {
          createdAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.employee.count({
        where: {
          createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo },
        },
      }),
      prisma.case.count({
        where: {
          createdAt: { gte: sevenDaysAgo },
          deletedAt: null,
        },
      }),
      prisma.case.count({
        where: {
          createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo },
          deletedAt: null,
        },
      }),
      prisma.task.count({
        where: {
          createdDate: { gte: sevenDaysAgo },
          deletedAt: null,
        },
      }),
      prisma.task.count({
        where: {
          createdDate: { gte: fourteenDaysAgo, lt: sevenDaysAgo },
          deletedAt: null,
        },
      }),
      prisma.task.count({
        where: {
          deletedAt: null,
          status: 'COMPLETED',
          completedDate: { gte: yesterdayStart, lt: todayStart },
        },
      }),
      prisma.user.count({
        where: {
          role: 'EMPLOYEE',
          lastLogin: { gte: todayStart },
        },
      }),
      prisma.user.count({
        where: {
          role: 'EMPLOYEE',
          lastLogin: { gte: yesterdayStart, lt: todayStart },
        },
      }),
      prisma.case.groupBy({
        by: ['status'],
        where: {
          deletedAt: null,
        },
        _count: {
          _all: true,
        },
      }),
      prisma.task.findMany({
        where: {
          deletedAt: null,
          OR: [
            { createdDate: { gte: weeklyStart } },
            { completedDate: { gte: weeklyStart } },
          ],
        },
        select: {
          createdDate: true,
          completedDate: true,
          status: true,
        },
      }),
      prisma.systemLog.findMany({
        orderBy: {
          createdAt: 'desc',
        },
        take: 8,
        include: {
          user: {
            select: {
              fullName: true,
            },
          },
        },
      }),
    ]);

    const dailyTasks = Array.from({ length: 7 }, (_, index) => {
      const dayStart = addDays(dailyStart, index);
      const dayEnd = addDays(dayStart, 1);

      const created = recentTasks.filter(
        (task) => task.createdDate >= dayStart && task.createdDate < dayEnd
      ).length;

      const completed = recentTasks.filter(
        (task) =>
          task.status === 'COMPLETED' &&
          task.completedDate &&
          task.completedDate >= dayStart &&
          task.completedDate < dayEnd
      ).length;

      return {
        name: dayStart.toLocaleDateString('en-US', { weekday: 'short' }),
        created,
        completed,
      };
    });

    const weeklyProductivity = Array.from({ length: 4 }, (_, index) => {
      const weekStart = addDays(todayStart, -27 + index * 7);
      const weekEnd = addDays(weekStart, 7);

      const assigned = recentTasks.filter(
        (task) => task.createdDate >= weekStart && task.createdDate < weekEnd
      ).length;

      const completed = recentTasks.filter(
        (task) =>
          task.status === 'COMPLETED' &&
          task.completedDate &&
          task.completedDate >= weekStart &&
          task.completedDate < weekEnd
      ).length;

      return {
        name: `Week ${index + 1}`,
        rate: assigned > 0 ? Math.round((completed / assigned) * 100) : 0,
      };
    });

    const caseCounts = {
      active: 0,
      underReview: 0,
      closed: 0,
      delayed: 0,
    };

    for (const row of caseStatusCounts) {
      if (row.status === 'ACTIVE' || row.status === 'PENDING') {
        caseCounts.active += row._count._all;
      } else if (row.status === 'UNDER_REVIEW') {
        caseCounts.underReview += row._count._all;
      } else if (row.status === 'CLOSED') {
        caseCounts.closed += row._count._all;
      } else if (row.status === 'DELAYED') {
        caseCounts.delayed += row._count._all;
      }
    }

    const recentActivity = recentLogs.map((log) => ({
      text: log.description || `${log.user?.fullName || 'System'} activity`,
      time: formatRelativeTime(log.createdAt),
      type: toActivityType(log.action, log.resourceType),
    }));

    return res.status(200).json({
      success: true,
      message: 'Admin dashboard fetched successfully',
      data: {
        kpis: {
          totalManagers,
          totalEmployees,
          activeCases,
          activeTasks,
          tasksCompletedToday,
          employeesOnline,
          trends: {
            totalManagers: trendLabel(managersCreatedLast7 - managersCreatedPrev7),
            totalEmployees: trendLabel(employeesCreatedLast7 - employeesCreatedPrev7),
            activeCases: trendLabel(casesCreatedLast7 - casesCreatedPrev7),
            activeTasks: trendLabel(tasksCreatedLast7 - tasksCreatedPrev7),
            tasksCompletedToday: trendLabel(tasksCompletedToday - tasksCompletedYesterday),
            employeesOnline: trendLabel(employeeLoginsToday - employeeLoginsYesterday),
          },
        },
        dailyTasks,
        weeklyProductivity,
        casesDistribution: caseCounts,
        recentActivity,
      },
    });
  } catch (error: any) {
    console.error('Error fetching admin dashboard:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch admin dashboard',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
