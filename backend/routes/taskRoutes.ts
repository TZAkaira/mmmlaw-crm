import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';
import { recomputeCasesProgress } from '../lib/caseProgress';
import { assertCaseOpen } from '../lib/caseStatusGuard';
import { bgSync } from '../services/calendarSync';
import { emitNotification } from '../services/notificationService';

export const taskRoutes = express.Router();

// Middleware for protecting routes
const protectedRoute = (req: Request, res: Response, next: NextFunction) => {
  authMiddleware(req, res, () => {
    adminMiddleware(req, res, next);
  });
};

const managerOrAdminMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }

  if (req.user.role !== 'ADMIN' && req.user.role !== 'MANAGER') {
    return res.status(403).json({
      success: false,
      message: 'Admin or Manager access required',
    });
  }

  next();
};

const protectedManagerOrAdminRoute = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  authMiddleware(req, res, () => {
    managerOrAdminMiddleware(req, res, next);
  });
};

const parseDate = (value?: string) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

async function generateTaskId(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.task.count({
    where: {
      taskId: {
        startsWith: `TSK-${year}-`,
      },
    },
  });

  return `TSK-${year}-${String(count + 1).padStart(5, '0')}`;
}

function computeTaskCompletionPercentage(task: {
  status: string;
  estimatedTime?: number | null;
  actualTime?: number | null;
}): number {
  const status = (task.status || '').toUpperCase();

  if (status === 'COMPLETED') {
    return 100;
  }

  if (status === 'CANCELLED') {
    return 0;
  }

  if (
    typeof task.estimatedTime === 'number' &&
    task.estimatedTime > 0 &&
    typeof task.actualTime === 'number' &&
    task.actualTime >= 0
  ) {
    const ratio = Math.round((task.actualTime / task.estimatedTime) * 100);
    return Math.max(0, Math.min(99, ratio));
  }

  if (status === 'IN_PROGRESS') {
    return 60;
  }

  if (status === 'DELAYED') {
    return 35;
  }

  return 15;
}

function getTaskVisibilityWhere(user?: Request['user']): Prisma.TaskWhereInput {
  if (!user) {
    return { id: '__NO_ACCESS__' };
  }

  switch (user.role) {
    case 'ADMIN':
      return {};
    case 'MANAGER':
      return {
        AND: [
          { deletedAt: null },
          {
            OR: [
              { assignee: { managerId: user.userId } },
              { createdById: user.userId },
              { caseFromIntake: { supervisorManagerId: user.userId } },
              { relatedCase: { supervisorManagerId: user.userId } },
            ],
          },
          {
            OR: [
              { caseFromIntakeId: null, relatedCaseId: null },
              { caseFromIntake: { deletedAt: null } },
              { relatedCase: { deletedAt: null } },
            ],
          },
        ],
      };
    case 'EMPLOYEE':
      return {
        AND: [
          { deletedAt: null },
          {
            OR: [{ assigneeId: user.userId }, { assignedToUserId: user.userId }],
          },
          {
            OR: [
              { caseFromIntakeId: null, relatedCaseId: null },
              { caseFromIntake: { deletedAt: null } },
              { relatedCase: { deletedAt: null } },
            ],
          },
        ],
      };
    case 'CLIENT':
      return {
        AND: [
          { deletedAt: null },
          {
            OR: [
              { caseFromIntake: { clientId: user.userId } },
              { relatedCase: { clientId: user.userId } },
            ],
          },
          {
            OR: [
              { caseFromIntakeId: null, relatedCaseId: null },
              { caseFromIntake: { deletedAt: null } },
              { relatedCase: { deletedAt: null } },
            ],
          },
        ],
      };
    default:
      return { id: '__NO_ACCESS__' };
  }
}

async function managerOwnsEmployee(
  managerId: string,
  employeeId: string
): Promise<boolean> {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      managerId,
    },
    select: { id: true },
  });

  return Boolean(employee);
}

async function managerOwnsCase(
  managerId: string,
  caseId: string
): Promise<boolean> {
  const caseItem = await prisma.case.findFirst({
    where: {
      id: caseId,
      supervisorManagerId: managerId,
      deletedAt: null,
    },
    select: { id: true },
  });

  return Boolean(caseItem);
}

const EMPLOYEE_ALLOWED_UPDATE_FIELDS = [
  'status',
  'notes',
  'actualTime',
  'completedDate',
] as const;

type EmployeeAllowedUpdateField =
  (typeof EMPLOYEE_ALLOWED_UPDATE_FIELDS)[number];

// ============================================================================
// Get All Tasks
// ============================================================================
taskRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { status, priority, assigneeId, assignedToId, caseId } = req.query;

    const where: Prisma.TaskWhereInput = {
      AND: [
        getTaskVisibilityWhere(req.user),
        {
          ...(typeof status === 'string' && status ? { status: status as any } : {}),
          ...(typeof priority === 'string' && priority
            ? { priority: priority as any }
            : {}),
          ...((typeof assigneeId === 'string' && assigneeId) ||
          (typeof assignedToId === 'string' && assignedToId)
            ? {
                assigneeId:
                  (assigneeId as string) || (assignedToId as string),
              }
            : {}),
          ...(typeof caseId === 'string' && caseId
            ? {
                OR: [
                  { caseFromIntakeId: caseId },
                  { relatedCaseId: caseId },
                ],
              }
            : {}),
        },
      ],
    };

    const tasks = await prisma.task.findMany({
      where,
      include: {
        assignee: {
          select: {
            id: true,
            user: {
              select: {
                fullName: true,
                email: true,
              },
            },
          },
        },
        assignedToUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        caseFromIntake: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
        relatedCase: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const transformedTasks = tasks.map((task) => ({
      ...task,
      dueDate: task.deadline,
      completionPercentage: computeTaskCompletionPercentage({
        status: task.status,
        estimatedTime: task.estimatedTime,
        actualTime: task.actualTime,
      }),
      deletedAt: task.deletedAt,
      isDeleted: Boolean(task.deletedAt),
      assignedToName: task.assignee?.user?.fullName,
      assignedToEmail: task.assignee?.user?.email,
      caseId: task.caseFromIntake?.id || task.relatedCase?.id || null,
      caseNumber:
        task.caseFromIntake?.caseNumber || task.relatedCase?.caseNumber || null,
      caseTitle: task.caseFromIntake?.title || task.relatedCase?.title || null,
    }));

    res.status(200).json({
      success: true,
      message: 'Tasks fetched successfully',
      data: transformedTasks,
    });
  } catch (error: any) {
    console.error('Error fetching tasks:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch tasks',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Task by ID
// ============================================================================
taskRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const task = await prisma.task.findFirst({
      where: {
        AND: [{ id }, getTaskVisibilityWhere(req.user)],
      },
      include: {
        assignee: {
          include: {
            user: {
              select: {
                fullName: true,
                email: true,
              },
            },
          },
        },
        assignedToUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        caseFromIntake: true,
        relatedCase: true,
      },
    });

    if (!task) {
      const taskExists = await prisma.task.findUnique({
        where: { id },
        select: { id: true },
      });

      if (taskExists) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to view this task',
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Task fetched successfully',
      data: {
        ...task,
        dueDate: task.deadline,
        completionPercentage: computeTaskCompletionPercentage({
          status: task.status,
          estimatedTime: task.estimatedTime,
          actualTime: task.actualTime,
        }),
      },
    });
  } catch (error: any) {
    console.error('Error fetching task:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch task',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Create Task (Admin or Manager only)
// ============================================================================
taskRoutes.post('/', protectedManagerOrAdminRoute, async (req: Request, res: Response) => {
  try {
    const {
      taskId,
      title,
      description,
      category,
      status,
      priority,
      assignedToId,
      assigneeId,
      assignedToUserId,
      caseId,
      caseFromIntakeId,
      relatedCaseId,
      dueDate,
      deadline,
      createdById,
      estimatedTime,
      notes,
    } = req.body;

    const resolvedAssigneeId = assigneeId || assignedToId;
    const resolvedDeadline = parseDate(deadline || dueDate);
    const resolvedTaskId = taskId || (await generateTaskId());
    const isManager = req.user?.role === 'MANAGER';
    const managerId = req.user?.userId;
    const resolvedCreatedById = isManager
      ? managerId
      : createdById || req.user?.userId;
    const resolvedCaseFromIntakeId = caseFromIntakeId || caseId || null;
    const linkedCaseIds = [resolvedCaseFromIntakeId, relatedCaseId].filter(
      (value): value is string => typeof value === 'string' && value.length > 0
    );

    if (!title || !resolvedAssigneeId || !resolvedDeadline || !resolvedCreatedById) {
      return res.status(400).json({
        success: false,
        message:
          'Missing required fields: title, assigneeId (or assignedToId), deadline (or dueDate), createdById',
      });
    }

    if (isManager && managerId) {
      const canAssignEmployee = await managerOwnsEmployee(
        managerId,
        resolvedAssigneeId
      );

      if (!canAssignEmployee) {
        return res.status(403).json({
          success: false,
          message:
            'Managers can only assign tasks to employees in their own team',
        });
      }

      for (const linkedCaseId of linkedCaseIds) {
        const canUseCase = await managerOwnsCase(managerId, linkedCaseId);
        if (!canUseCase) {
          return res.status(403).json({
            success: false,
            message:
              'Managers can only link tasks to cases under their supervision',
          });
        }
      }
    }

    // Business rule (BUG-2): a closed case is read-only — reject new tasks on it.
    for (const linkedCaseId of linkedCaseIds) {
      await assertCaseOpen(linkedCaseId, 'create a task');
    }

    const task = await prisma.task.create({
      data: {
        taskId: resolvedTaskId,
        title,
        description: description || null,
        category: category || 'GENERAL',
        status: status || 'PENDING',
        priority: priority || 'MEDIUM',
        deadline: resolvedDeadline,
        assigneeId: resolvedAssigneeId,
        assignedToUserId: assignedToUserId || resolvedAssigneeId,
        createdById: resolvedCreatedById,
        caseFromIntakeId: resolvedCaseFromIntakeId,
        relatedCaseId: relatedCaseId || null,
        estimatedTime:
          typeof estimatedTime === 'number' ? estimatedTime : null,
        notes: notes || null,
      },
      include: {
        assignee: true,
        assignedToUser: true,
        caseFromIntake: true,
        relatedCase: true,
      },
    });

    // Keep the case progress cache in sync (derived from tasks).
    await recomputeCasesProgress([resolvedCaseFromIntakeId, relatedCaseId]);
    bgSync.task(task.id); // calendar auto-event for the task due date

    // Notify the assignee that a task has been assigned to them (plan F4), with a
    // deep link to the task. Skip if the assignee is the creator (self-assign).
    if (task.assignedToUserId && task.assignedToUserId !== resolvedCreatedById) {
      const creator = resolvedCreatedById
        ? await prisma.user.findUnique({ where: { id: resolvedCreatedById }, select: { fullName: true } })
        : null;
      const actor = creator?.fullName;
      await emitNotification({
        userId: task.assignedToUserId,
        type: 'TASK_ASSIGNMENT',
        title: actor ? `${actor} assigned you "${task.title}"` : `Task assigned: "${task.title}"`,
        description: `You have a new task: "${task.title}".`,
        priority: 'HIGH',
        relatedEntityType: 'TASK',
        relatedEntityId: task.id,
        actionUrl: `/workspace/task/${task.id}`,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: task,
    });
  } catch (error: any) {
    console.error('Error creating task:', error);
    res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Failed to create task',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Update Task
// ============================================================================
taskRoutes.put('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      category,
      status,
      priority,
      assignedToId,
      assigneeId,
      assignedToUserId,
      caseId,
      caseFromIntakeId,
      relatedCaseId,
      dueDate,
      deadline,
      estimatedTime,
      actualTime,
      notes,
      completedDate,
    } = req.body;

    const isEmployee = req.user?.role === 'EMPLOYEE';

    if (isEmployee) {
      const forbiddenFields = Object.keys(req.body).filter((key) => {
        return (
          !EMPLOYEE_ALLOWED_UPDATE_FIELDS.includes(
            key as EmployeeAllowedUpdateField
          ) && req.body[key] !== undefined
        );
      });

      if (forbiddenFields.length > 0) {
        return res.status(403).json({
          success: false,
          message: `Employees can only update status, notes, actualTime, and completedDate. Forbidden fields: ${forbiddenFields.join(
            ', '
          )}`,
        });
      }
    }

    const canAccessTask = await prisma.task.findFirst({
      where: {
        AND: [{ id }, getTaskVisibilityWhere(req.user)],
      },
      select: { id: true },
    });

    if (!canAccessTask) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to update this task',
      });
    }

    const resolvedDeadline = parseDate(deadline || dueDate);
    const resolvedAssigneeId = assigneeId || assignedToId;
    const parsedCompletedDate = parseDate(completedDate);

    const existingTask = await prisma.task.findUnique({
      where: { id },
      select: {
        id: true,
        assigneeId: true,
        caseFromIntakeId: true,
        relatedCaseId: true,
        assignee: {
          select: {
            managerId: true,
          },
        },
      },
    });

    if (!existingTask) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    if (req.user?.role === 'MANAGER' && req.user.userId) {
      const managerId = req.user.userId;

      if (existingTask.assignee.managerId !== managerId) {
        return res.status(403).json({
          success: false,
          message:
            'Managers can only manage tasks assigned to employees in their own team',
        });
      }

      const nextAssigneeId = resolvedAssigneeId || existingTask.assigneeId;
      const canAssignEmployee = await managerOwnsEmployee(
        managerId,
        nextAssigneeId
      );

      if (!canAssignEmployee) {
        return res.status(403).json({
          success: false,
          message:
            'Managers can only assign tasks to employees in their own team',
        });
      }

      const nextCaseFromIntakeId =
        caseFromIntakeId !== undefined || caseId !== undefined
          ? caseFromIntakeId || caseId || null
          : existingTask.caseFromIntakeId;

      const nextRelatedCaseId =
        relatedCaseId !== undefined
          ? relatedCaseId || null
          : existingTask.relatedCaseId;

      const linkedCaseIds = [nextCaseFromIntakeId, nextRelatedCaseId].filter(
        (value): value is string => typeof value === 'string' && value.length > 0
      );

      for (const linkedCaseId of linkedCaseIds) {
        const canUseCase = await managerOwnsCase(managerId, linkedCaseId);
        if (!canUseCase) {
          return res.status(403).json({
            success: false,
            message:
              'Managers can only link tasks to cases under their supervision',
          });
        }
      }
    }

    const updateData: Prisma.TaskUpdateInput = isEmployee
      ? {
          status: status || undefined,
          actualTime:
            actualTime !== undefined ? Number(actualTime) : undefined,
          notes: notes !== undefined ? notes : undefined,
          completedDate:
            completedDate !== undefined
              ? parsedCompletedDate || null
              : status === 'COMPLETED'
                ? new Date()
                : undefined,
        }
      : {
          title: title || undefined,
          description: description || undefined,
          category: category || undefined,
          status: status || undefined,
          priority: priority || undefined,
          assigneeId: resolvedAssigneeId || undefined,
          assignedToUserId:
            assignedToUserId || resolvedAssigneeId || undefined,
          caseFromIntakeId: caseFromIntakeId || caseId || undefined,
          relatedCaseId: relatedCaseId || undefined,
          deadline: resolvedDeadline || undefined,
          estimatedTime:
            estimatedTime !== undefined ? Number(estimatedTime) : undefined,
          actualTime:
            actualTime !== undefined ? Number(actualTime) : undefined,
          notes: notes !== undefined ? notes : undefined,
          completedDate:
            completedDate !== undefined
              ? parsedCompletedDate || null
              : status === 'COMPLETED'
                ? new Date()
                : undefined,
        };

    const task = await prisma.task.update({
      where: { id },
      data: updateData,
      include: {
        assignee: true,
        assignedToUser: true,
        caseFromIntake: true,
        relatedCase: true,
      },
    });

    // Recompute progress for the case(s) this task touched — including any
    // previous case link in case the task was re-assigned to a different case.
    await recomputeCasesProgress([
      existingTask.caseFromIntakeId,
      existingTask.relatedCaseId,
      task.caseFromIntakeId,
      task.relatedCaseId,
    ]);
    bgSync.task(task.id); // resync calendar event (due/assignee/status/priority may have changed)

    res.status(200).json({
      success: true,
      message: 'Task updated successfully',
      data: task,
    });
  } catch (error: any) {
    console.error('Error updating task:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update task',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Delete Task (Admin only)
// ============================================================================
taskRoutes.delete('/:id', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existingTask = await prisma.task.findUnique({
      where: { id },
      select: {
        id: true,
        deletedAt: true,
        caseFromIntakeId: true,
        relatedCaseId: true,
      },
    });

    if (!existingTask) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    if (!existingTask.deletedAt) {
      await prisma.task.update({
        where: { id },
        data: {
          deletedAt: new Date(),
        },
      });

      // Removing a task changes the case's task totals.
      await recomputeCasesProgress([existingTask.caseFromIntakeId, existingTask.relatedCaseId]);
      bgSync.task(id); // soft-deleted → removes its calendar event

      return res.status(200).json({
        success: true,
        stage: 'soft-delete',
        message:
          'Task marked as deleted. Delete again to permanently remove this task from the database.',
      });
    }

    await prisma.task.delete({
      where: { id },
    });

    await recomputeCasesProgress([existingTask.caseFromIntakeId, existingTask.relatedCaseId]);
    bgSync.task(id); // hard-deleted → removes its calendar event

    res.status(200).json({
      success: true,
      stage: 'hard-delete',
      message: 'Task permanently deleted from database',
    });
  } catch (error: any) {
    console.error('Error deleting task:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete task',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
