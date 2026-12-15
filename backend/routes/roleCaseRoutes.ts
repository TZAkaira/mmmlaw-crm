import express, { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { authMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { getCaseVisibilityWhere } from '../lib/caseAccess';
import { isCaseUnlocked } from '../lib/poaGate';

type SupportedRole = 'ADMIN' | 'MANAGER' | 'EMPLOYEE';

function requireRole(role: SupportedRole) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (req.user.role !== role) {
      return res.status(403).json({
        success: false,
        message: `${role} access required`,
      });
    }

    next();
  };
}

function mapCaseListItem(caseItem: any) {
  return {
    id: caseItem.id,
    caseNumber: caseItem.caseNumber,
    title: caseItem.title,
    description: caseItem.description,
    status: caseItem.status,
    priority: caseItem.priority,
    deletedAt: caseItem.deletedAt,
    isDeleted: Boolean(caseItem.deletedAt),
    clientName: caseItem.client?.user.fullName,
    clientEmail: caseItem.client?.user.email,
    assignedToName: caseItem.assignedEmployee?.user.fullName,
    assignedToEmail: caseItem.assignedEmployee?.user.email,
    managerName: caseItem.supervisorManager?.user.fullName,
    managerEmail: caseItem.supervisorManager?.user.email,
    teamName: caseItem.team?.name,
    teamSlogan: caseItem.team?.slogan,
    teamMembers: caseItem.assignedEmployees.map((assignment: any) => ({
      id: assignment.employee.id,
      name: assignment.employee.fullName,
      email: assignment.employee.email,
      role: assignment.role,
    })),
    createdAt: caseItem.createdAt,
    updatedAt: caseItem.updatedAt,
  };
}

function buildRoleCaseRouter(role: SupportedRole) {
  const router = express.Router();

  router.use(authMiddleware);
  router.use(requireRole(role));

  router.get('/', async (req: Request, res: Response) => {
    try {
      const { status, priority } = req.query;

      const where: Prisma.CaseWhereInput = {
        AND: [
          getCaseVisibilityWhere(req.user),
          {
            ...(typeof status === 'string' && status ? { status: status as any } : {}),
            ...(typeof priority === 'string' && priority
              ? { priority: priority as any }
              : {}),
          },
        ],
      };

      const cases = await prisma.case.findMany({
        where,
        include: {
          team: {
            select: {
              id: true,
              name: true,
              slogan: true,
            },
          },
          client: {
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
          assignedEmployee: {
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
          supervisorManager: {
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
          assignedEmployees: {
            select: {
              role: true,
              assignedAt: true,
              employee: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
            orderBy: { assignedAt: 'asc' },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      return res.status(200).json({
        success: true,
        message: `${role} cases fetched successfully`,
        data: cases.map(mapCaseListItem),
      });
    } catch (error: any) {
      console.error(`Error fetching ${role.toLowerCase()} cases:`, error);
      return res.status(500).json({
        success: false,
        message: `Failed to fetch ${role.toLowerCase()} cases`,
        error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  });

  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      if (!id || typeof id !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Invalid or missing case ID',
        });
      }

      const caseItem = await prisma.case.findFirst({
        where: {
          AND: [{ id }, getCaseVisibilityWhere(req.user)],
        },
        include: {
          team: {
            select: {
              id: true,
              name: true,
              slogan: true,
            },
          },
          client: {
            select: {
              id: true,
              user: {
                select: {
                  fullName: true,
                  email: true,
                  phone: true,
                },
              },
            },
          },
          assignedEmployee: {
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
          supervisorManager: {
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
          assignedEmployees: {
            select: {
              id: true,
              role: true,
              assignedAt: true,
              assignedByManagerId: true,
              employee: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
            orderBy: { assignedAt: 'asc' },
          },
          tasks: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
          },
          documents: {
            where: { deletedAt: null },
            orderBy: { uploadedDate: 'desc' },
          },
          messages: {
            where: { deletedAt: null },
            include: {
              author: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  role: true,
                },
              },
            },
            orderBy: { timestamp: 'asc' },
          },
          timeline: {
            include: {
              author: {
                select: {
                  id: true,
                  fullName: true,
                  role: true,
                },
              },
            },
            orderBy: { timestamp: 'desc' },
            take: 50,
          },
          intakeRequest: {
            select: {
              id: true,
              caseType: true,
              description: true,
              priority: true,
              status: true,
              createdAt: true,
              client: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                },
              },
            },
          },
        },
      });

      if (!caseItem) {
        const caseExists = await prisma.case.findUnique({
          where: { id },
          select: { id: true },
        });

        if (caseExists) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to view this case',
          });
        }

        return res.status(404).json({
          success: false,
          message: 'Case not found',
        });
      }

      // POA signature gate: is Court / Parties / Hearing editable yet?
      const unlocked = await isCaseUnlocked(caseItem.id);

      return res.status(200).json({
        success: true,
        message: `${role} case fetched successfully`,
        data: { ...caseItem, unlocked },
      });
    } catch (error: any) {
      console.error(`Error fetching ${role.toLowerCase()} case:`, error);
      return res.status(500).json({
        success: false,
        message: `Failed to fetch ${role.toLowerCase()} case`,
        error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  });

  if (role === 'MANAGER') {
    router.patch('/:id/team-assignments', async (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        const managerId = req.user?.userId;
        const { employeeIds, primaryEmployeeId } = req.body || {};

        if (!id || typeof id !== 'string') {
          return res.status(400).json({
            success: false,
            message: 'Invalid or missing case ID',
          });
        }

        if (!managerId || typeof managerId !== 'string') {
          return res.status(401).json({
            success: false,
            message: 'Authentication required',
          });
        }

        if (!Array.isArray(employeeIds)) {
          return res.status(400).json({
            success: false,
            message: 'employeeIds must be an array',
          });
        }

        const normalizedEmployeeIds = Array.from(
          new Set(
            employeeIds
              .filter((value: unknown): value is string => typeof value === 'string')
              .map((value) => value.trim())
              .filter(Boolean)
          )
        );

        if (normalizedEmployeeIds.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'At least one employee must be assigned to the case',
          });
        }

        if (normalizedEmployeeIds.length > 3) {
          return res.status(400).json({
            success: false,
            message: 'Maximum 3 employees can be assigned to a case',
          });
        }

        if (primaryEmployeeId !== undefined && typeof primaryEmployeeId !== 'string') {
          return res.status(400).json({
            success: false,
            message: 'primaryEmployeeId must be a string when provided',
          });
        }

        const normalizedPrimaryEmployeeId =
          typeof primaryEmployeeId === 'string' && primaryEmployeeId.trim()
            ? primaryEmployeeId.trim()
            : normalizedEmployeeIds[0];

        if (!normalizedEmployeeIds.includes(normalizedPrimaryEmployeeId)) {
          return res.status(400).json({
            success: false,
            message: 'Primary assignee must be part of the assigned employee list',
          });
        }

        const managedCase = await prisma.case.findFirst({
          where: {
            id,
            deletedAt: null,
            OR: [{ supervisorManagerId: managerId }, { createdByManagerId: managerId }],
          },
          select: {
            id: true,
            caseNumber: true,
            assignedEmployeeId: true,
          },
        });

        if (!managedCase) {
          const caseExists = await prisma.case.findUnique({
            where: { id },
            select: { id: true },
          });

          return res.status(caseExists ? 403 : 404).json({
            success: false,
            message: caseExists
              ? 'You do not have permission to manage this case team'
              : 'Case not found',
          });
        }

        const ownedEmployees = await prisma.employee.findMany({
          where: {
            id: { in: normalizedEmployeeIds },
            managerId,
            user: {
              deletedAt: null,
              isActive: true,
            },
          },
          select: {
            id: true,
          },
        });

        if (ownedEmployees.length !== normalizedEmployeeIds.length) {
          return res.status(403).json({
            success: false,
            message:
              'Managers can only assign active employees that belong to their own team',
          });
        }

        await prisma.$transaction(
          async (tx) => {
            await tx.caseAssignment.deleteMany({
              where: {
                caseId: id,
              },
            });

            await tx.caseAssignment.createMany({
              data: normalizedEmployeeIds.map((employeeId) => ({
                caseId: id,
                employeeId,
                role:
                  employeeId === normalizedPrimaryEmployeeId
                    ? 'PRIMARY_COUNSEL'
                    : 'ASSOCIATE',
                assignedAt: new Date(),
                assignedByManagerId: managerId,
              })),
            });

            await tx.case.update({
              where: { id },
              data: {
                assignedEmployeeId: normalizedPrimaryEmployeeId,
              },
            });

            await tx.caseTimeline.create({
              data: {
                caseId: id,
                authorId: managerId,
                type: 'UPDATE',
                description: `Case team assignments updated (${normalizedEmployeeIds.length} members)`,
                changedField: 'assignedEmployees',
              },
            });

            await tx.auditLog.create({
              data: {
                action: 'CASE_ASSIGNMENTS_UPDATED',
                entityType: 'Case',
                entityId: id,
                performedById: managerId,
                details: JSON.stringify({
                  caseNumber: managedCase.caseNumber,
                  previousPrimaryAssigneeId: managedCase.assignedEmployeeId,
                  primaryAssigneeId: normalizedPrimaryEmployeeId,
                  assignedEmployeeIds: normalizedEmployeeIds,
                }),
                timestamp: new Date(),
              },
            });
          },
          {
            maxWait: 10_000,
            timeout: 30_000,
          }
        );

        const updatedCase = await prisma.case.findFirst({
          where: {
            AND: [{ id }, getCaseVisibilityWhere(req.user)],
          },
          include: {
            team: {
              select: {
                id: true,
                name: true,
                slogan: true,
              },
            },
            client: {
              select: {
                id: true,
                user: {
                  select: {
                    fullName: true,
                    email: true,
                    phone: true,
                  },
                },
              },
            },
            assignedEmployee: {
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
            supervisorManager: {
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
            assignedEmployees: {
              select: {
                id: true,
                role: true,
                assignedAt: true,
                assignedByManagerId: true,
                employee: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                  },
                },
              },
              orderBy: { assignedAt: 'asc' },
            },
            tasks: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
            },
            documents: {
              where: { deletedAt: null },
              orderBy: { uploadedDate: 'desc' },
            },
            messages: {
              where: { deletedAt: null },
              include: {
                author: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    role: true,
                  },
                },
              },
              orderBy: { timestamp: 'asc' },
            },
            timeline: {
              include: {
                author: {
                  select: {
                    id: true,
                    fullName: true,
                    role: true,
                  },
                },
              },
              orderBy: { timestamp: 'desc' },
              take: 50,
            },
          },
        });

        if (!updatedCase) {
          return res.status(404).json({
            success: false,
            message: 'Case not found after update',
          });
        }

        return res.status(200).json({
          success: true,
          message: 'Case team assignments updated successfully',
          data: updatedCase,
        });
      } catch (error: any) {
        console.error('Error updating manager case team assignments:', error);
        return res.status(500).json({
          success: false,
          message: error.message || 'Failed to update case team assignments',
          error: process.env.NODE_ENV === 'development' ? error.message : undefined,
        });
      }
    });
  }

  return router;
}

export const adminCaseRoutes = buildRoleCaseRouter('ADMIN');
export const managerCaseRoutes = buildRoleCaseRouter('MANAGER');
export const employeeCaseRoutes = buildRoleCaseRouter('EMPLOYEE');
