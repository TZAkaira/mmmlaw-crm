import express, { NextFunction, Request, Response } from 'express';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';
import { getCaseVisibilityWhere } from '../lib/caseAccess';
import { syncIntakeStatusFromCase } from '../services/intakeService';
import { emitNotification } from '../services/notificationService';
import { displayProgress } from '../lib/caseProgress';
import { bgSync } from '../services/calendarSync';
import { assertCaseUnlockedForGatedChange, isCaseUnlocked } from '../lib/poaGate';

export const caseRoutes = express.Router();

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

// ============================================================================
// Get All Cases
// ============================================================================
caseRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { status, priority } = req.query;

    const where: Prisma.CaseWhereInput = {
      AND: [
        getCaseVisibilityWhere(req.user),
        {
          ...(typeof status === 'string' && status ? { status: status as any } : {}),
          ...(typeof priority === 'string' && priority ? { priority: priority as any } : {}),
        },
      ],
    };

    const cases = await prisma.case.findMany({
      where,
      include: {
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

    // Transform to match frontend expectations
    const transformedCases = cases.map((caseItem) => ({
      id: caseItem.id,
      caseNumber: caseItem.caseNumber,
      title: caseItem.title,
      type: caseItem.type,
      court: caseItem.court,
      description: caseItem.description,
      status: caseItem.status,
      priority: caseItem.priority,
      openDate: caseItem.openDate,
      nextHearing: caseItem.nextHearing,
      estimatedConclusion: caseItem.estimatedConclusion,
      progressPercentage: displayProgress(caseItem),
      totalTasks: caseItem.totalTasks,
      completedTasks: caseItem.completedTasks,
      isConfidential: caseItem.isConfidential,
      clientName: caseItem.client?.user.fullName,
      clientEmail: caseItem.client?.user.email,
      assignedToName: caseItem.assignedEmployee?.user.fullName,
      assignedToEmail: caseItem.assignedEmployee?.user.email,
      managerName: caseItem.supervisorManager?.user.fullName,
      managerEmail: caseItem.supervisorManager?.user.email,
      deletedAt: caseItem.deletedAt,
      isDeleted: Boolean(caseItem.deletedAt),
      teamMembers: caseItem.assignedEmployees.map((assignment) => ({
        id: assignment.employee.id,
        name: assignment.employee.fullName,
        email: assignment.employee.email,
        role: assignment.role,
      })),
      createdAt: caseItem.createdAt,
      updatedAt: caseItem.updatedAt,
    }));

    res.status(200).json({
      success: true,
      message: 'Cases fetched successfully',
      data: transformedCases,
    });
  } catch (error: any) {
    console.error('Error fetching cases:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch cases',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Case by ID
// ============================================================================
caseRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const isClient = req.user?.role === 'CLIENT';

    const caseItem = await prisma.case.findFirst({
      where: {
        AND: [{ id }, getCaseVisibilityWhere(req.user)],
      },
      include: {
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
          where: {
            deletedAt: null,
            ...(isClient ? { isInternal: false } : {}),
          },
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

    res.status(200).json({
      success: true,
      message: 'Case fetched successfully',
      // Override the stored task-only percentage with the workflow-derived
      // display progress so the detail screen matches the list everywhere.
      data: { ...caseItem, progressPercentage: displayProgress(caseItem), unlocked },
    });
  } catch (error: any) {
    console.error('Error fetching case:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch case',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Case Messages
// ============================================================================
caseRoutes.get('/:id/messages', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing case ID',
      });
    }

    const accessibleCase = await prisma.case.findFirst({
      where: {
        AND: [{ id }, getCaseVisibilityWhere(req.user)],
      },
      select: { id: true },
    });

    if (!accessibleCase) {
      const exists = await prisma.case.findUnique({
        where: { id },
        select: { id: true },
      });

      if (exists) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to view case messages',
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Case not found',
      });
    }

    const isClient = req.user?.role === 'CLIENT';

    const messages = await prisma.caseMessage.findMany({
      where: {
        caseId: id,
        deletedAt: null,
        ...(isClient ? { isInternal: false } : {}),
      },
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
    });

    return res.status(200).json({
      success: true,
      message: 'Case messages fetched successfully',
      data: messages,
      count: messages.length,
    });
  } catch (error: any) {
    console.error('Error fetching case messages:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch case messages',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Post Case Message
// ============================================================================
caseRoutes.post('/:id/messages', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { content, isInternal } = req.body;
    const authorId = req.user?.userId;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing case ID',
      });
    }

    if (!authorId || typeof authorId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Message content is required',
      });
    }

    const messageContent = content.trim();
    if (messageContent.length > 5000) {
      return res.status(400).json({
        success: false,
        message: 'Message content must be 5000 characters or less',
      });
    }

    const accessibleCase = await prisma.case.findFirst({
      where: {
        AND: [{ id }, getCaseVisibilityWhere(req.user)],
      },
      select: { id: true },
    });

    if (!accessibleCase) {
      const exists = await prisma.case.findUnique({
        where: { id },
        select: { id: true },
      });

      if (exists) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to post in this case',
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Case not found',
      });
    }

    const canMarkInternal = req.user?.role !== 'CLIENT';

    const message = await prisma.caseMessage.create({
      data: {
        caseId: id,
        authorId,
        content: messageContent,
        isInternal: canMarkInternal ? Boolean(isInternal) : false,
      },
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
    });

    await prisma.case.update({
      where: { id },
      data: {
        messageCount: {
          increment: 1,
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Case message posted successfully',
      data: message,
    });
  } catch (error: any) {
    console.error('Error posting case message:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to post case message',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Create Case (Admin or Manager only)
// ============================================================================
caseRoutes.post('/', protectedManagerOrAdminRoute, async (req: Request, res: Response) => {
  try {
    const {
      caseNumber,
      title,
      type,
      court,
      description,
      status,
      priority,
      clientId,
      managerId,
      assignedEmployeeId,
      supervisorManagerId,
      createdByManagerId,
      nextHearing,
      estimatedConclusion,
      caseAmount,
      notes,
      isConfidential,
    } = req.body;

    const resolvedSupervisorManagerId =
      supervisorManagerId || managerId || req.user?.userId;
    const resolvedAssignedEmployeeId = assignedEmployeeId || managerId;
    const resolvedCreatedByManagerId =
      createdByManagerId || req.user?.userId || null;

    // Validate input
    if (
      !caseNumber ||
      !title ||
      !type ||
      !court ||
      !resolvedAssignedEmployeeId ||
      !resolvedSupervisorManagerId
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Missing required fields: caseNumber, title, type, court, assignedEmployeeId, supervisorManagerId',
      });
    }

    if (
      req.user?.role === 'MANAGER' &&
      resolvedSupervisorManagerId !== req.user.userId
    ) {
      return res.status(403).json({
        success: false,
        message: 'Managers can only create cases under their own management scope',
      });
    }

    // Create case
    const newCase = await prisma.case.create({
      data: {
        caseNumber,
        title,
        type,
        court,
        description: description || null,
        status: status || 'PENDING',
        priority: priority || 'MEDIUM',
        clientId: clientId || null,
        assignedEmployeeId: resolvedAssignedEmployeeId,
        supervisorManagerId: resolvedSupervisorManagerId,
        createdByManagerId: resolvedCreatedByManagerId,
        nextHearing: nextHearing ? new Date(nextHearing) : null,
        estimatedConclusion: estimatedConclusion
          ? new Date(estimatedConclusion)
          : null,
        caseAmount:
          caseAmount !== undefined && caseAmount !== null ? caseAmount : null,
        notes: notes || null,
        isConfidential: Boolean(isConfidential),
      },
      include: {
        client: true,
        assignedEmployee: true,
        supervisorManager: true,
        assignedEmployees: true,
      },
    });

    if (req.user?.userId) {
      await prisma.caseTimeline.create({
        data: {
          caseId: newCase.id,
          authorId: req.user.userId,
          type: 'CREATED',
          description: `Case #${newCase.caseNumber} was created`,
          newStatus: newCase.status,
          changedField: 'status',
        },
      });
    }

    bgSync.case(newCase.id); // calendar events for hearing/deadline

    res.status(201).json({
      success: true,
      message: 'Case created successfully',
      data: newCase,
    });
  } catch (error: any) {
    console.error('Error creating case:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create case',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Update Case (Admin or Manager only)
// ============================================================================
caseRoutes.put('/:id', protectedManagerOrAdminRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      status,
      priority,
      managerId,
      assignedEmployeeId,
      supervisorManagerId,
      nextHearing,
      court,
      opposingParty,
      estimatedConclusion,
      caseAmount,
      notes,
      isConfidential,
      expectedUpdatedAt,
    } = req.body;

    const existingCase = await prisma.case.findFirst({
      where: {
        AND: [{ id }, getCaseVisibilityWhere(req.user)],
      },
      select: {
        id: true,
        caseNumber: true,
        status: true,
        nextHearing: true,
        court: true,
        opposingParty: true,
        updatedAt: true,
      },
    });

    if (!existingCase) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to update this case',
      });
    }

    // POA signature gate: Court / Parties / Hearing are locked until the case
    // has a VERIFIED (APPROVED) POA. Only flag fields whose value actually changes.
    const changingGated: string[] = [];
    if (nextHearing !== undefined) {
      const cur = existingCase.nextHearing ? new Date(existingCase.nextHearing).getTime() : null;
      const nxt = nextHearing ? new Date(nextHearing).getTime() : null;
      if (cur !== nxt) changingGated.push('nextHearing');
    }
    if (court !== undefined && court !== existingCase.court) changingGated.push('court');
    if (opposingParty !== undefined && opposingParty !== existingCase.opposingParty) changingGated.push('opposingParty');
    try {
      await assertCaseUnlockedForGatedChange(id, changingGated, req.user!.role);
    } catch (e: any) {
      return res.status(e.status || 403).json({ success: false, message: e.message });
    }

    // CONC-1: optimistic concurrency. If the client sent the version (updatedAt) it
    // last saw, atomically claim it — bumping updatedAt only if it still matches. A
    // concurrent edit that already changed the row loses the claim (count 0) and gets
    // a 409, instead of silently overwriting the other person's changes.
    if (expectedUpdatedAt) {
      const claim = await prisma.case.updateMany({
        where: { id, updatedAt: new Date(expectedUpdatedAt) },
        data: { updatedAt: new Date() },
      });
      if (claim.count === 0) {
        return res.status(409).json({
          success: false,
          code: 'STALE_UPDATE',
          message: 'This case was modified by someone else since you opened it. Please refresh and reapply your changes.',
        });
      }
    }

    const updatedCase = await prisma.case.update({
      where: { id },
      data: {
        title: title || undefined,
        description: description || undefined,
        status: status || undefined,
        priority: priority || undefined,
        assignedEmployeeId: assignedEmployeeId || undefined,
        supervisorManagerId: supervisorManagerId || managerId || undefined,
        nextHearing:
          nextHearing !== undefined
            ? nextHearing
              ? new Date(nextHearing)
              : null
            : undefined,
        court: court !== undefined ? court : undefined,
        opposingParty: opposingParty !== undefined ? opposingParty : undefined,
        estimatedConclusion:
          estimatedConclusion !== undefined
            ? estimatedConclusion
              ? new Date(estimatedConclusion)
              : null
            : undefined,
        caseAmount:
          caseAmount !== undefined
            ? caseAmount === null
              ? null
              : caseAmount
            : undefined,
        notes: notes !== undefined ? notes : undefined,
        isConfidential:
          isConfidential !== undefined ? Boolean(isConfidential) : undefined,
      },
      include: {
        client: true,
        assignedEmployee: true,
        supervisorManager: true,
        assignedEmployees: true,
      },
    });

    if (req.user?.userId) {
      const statusChanged = updatedCase.status !== existingCase.status;

      await prisma.caseTimeline.create({
        data: {
          caseId: updatedCase.id,
          authorId: req.user.userId,
          type: statusChanged ? 'STATUS_CHANGE' : 'UPDATE',
          description: statusChanged
            ? `Case #${updatedCase.caseNumber} status updated to ${updatedCase.status}`
            : `Case #${updatedCase.caseNumber} was updated`,
          previousStatus: statusChanged ? existingCase.status : null,
          newStatus: statusChanged ? updatedCase.status : null,
          changedField: statusChanged ? 'status' : 'case',
        },
      });

      // Sync intake status when case status changes
      if (statusChanged) {
        await syncIntakeStatusFromCase(updatedCase.id, updatedCase.status, req.user.userId);

        // Notify the people working/following the case (assigned team + client),
        // excluding whoever made the change (plan F4).
        const recipients = [
          updatedCase.clientId,
          updatedCase.assignedEmployeeId,
          ...(updatedCase.assignedEmployees || []).map((a: any) => a.employeeId),
        ].filter((uid) => uid && uid !== req.user!.userId);

        const prettyStatus = String(updatedCase.status)
          .toLowerCase()
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (m) => m.toUpperCase());
        await emitNotification({
          userId: recipients,
          type: 'CASE_UPDATE',
          title: `Case #${updatedCase.caseNumber} moved to ${prettyStatus}`,
          description: `Case #${updatedCase.caseNumber} is now ${prettyStatus}.`,
          relatedEntityType: 'CASE',
          relatedEntityId: updatedCase.id,
          actionUrl: `/dashboard/cases/${updatedCase.id}`,
        });
      }
    }

    bgSync.case(updatedCase.id); // resync hearing/deadline calendar events (owners/dates/status)

    res.status(200).json({
      success: true,
      message: 'Case updated successfully',
      data: updatedCase,
    });
  } catch (error: any) {
    console.error('Error updating case:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update case',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Recover Case (Admin only)
// ============================================================================
caseRoutes.patch('/:id/recover', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existingCase = await prisma.case.findUnique({
      where: { id },
      select: {
        id: true,
        caseNumber: true,
        deletedAt: true,
      },
    });

    if (!existingCase) {
      return res.status(404).json({
        success: false,
        message: 'Case not found',
      });
    }

    if (!existingCase.deletedAt) {
      return res.status(400).json({
        success: false,
        message: 'Case is not soft deleted',
      });
    }

    const softDeleteTimestamp = existingCase.deletedAt;

    await prisma.$transaction(async (tx) => {
      await tx.case.update({
        where: { id },
        data: {
          deletedAt: null,
        },
      });

      await tx.task.updateMany({
        where: {
          deletedAt: softDeleteTimestamp,
          OR: [{ caseFromIntakeId: id }, { relatedCaseId: id }],
        },
        data: {
          deletedAt: null,
        },
      });

      await tx.invoice.updateMany({
        where: {
          relatedCaseId: id,
          deletedAt: softDeleteTimestamp,
        },
        data: {
          deletedAt: null,
        },
      });

      await tx.caseDocument.updateMany({
        where: {
          caseId: id,
          deletedAt: softDeleteTimestamp,
        },
        data: {
          deletedAt: null,
        },
      });

      await tx.caseMessage.updateMany({
        where: {
          caseId: id,
          deletedAt: softDeleteTimestamp,
        },
        data: {
          deletedAt: null,
        },
      });
    });

    return res.status(200).json({
      success: true,
      stage: 'recover',
      message: 'Case recovered successfully',
    });
  } catch (error: any) {
    console.error('Error recovering case:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to recover case',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Delete Case (Admin only)
// ============================================================================
caseRoutes.delete('/:id', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existingCase = await prisma.case.findUnique({
      where: { id },
      select: {
        id: true,
        caseNumber: true,
        deletedAt: true,
      },
    });

    if (!existingCase) {
      return res.status(404).json({
        success: false,
        message: 'Case not found',
      });
    }

    if (!existingCase.deletedAt) {
      const deletedAt = new Date();

      await prisma.$transaction(async (tx) => {
        await tx.case.update({
          where: { id },
          data: {
            deletedAt,
          },
        });

        await tx.task.updateMany({
          where: {
            deletedAt: null,
            OR: [{ caseFromIntakeId: id }, { relatedCaseId: id }],
          },
          data: {
            deletedAt,
          },
        });

        await tx.invoice.updateMany({
          where: {
            relatedCaseId: id,
            deletedAt: null,
          },
          data: {
            deletedAt,
          },
        });

        await tx.caseDocument.updateMany({
          where: {
            caseId: id,
            deletedAt: null,
          },
          data: {
            deletedAt,
          },
        });

        await tx.caseMessage.updateMany({
          where: {
            caseId: id,
            deletedAt: null,
          },
          data: {
            deletedAt,
          },
        });
      });

      return res.status(200).json({
        success: true,
        stage: 'soft-delete',
        message:
          'Case marked as deleted. Delete again to permanently remove it from the database.',
      });
    }

    await prisma.$transaction(async (tx) => {
      const invoices = await tx.invoice.findMany({
        where: {
          relatedCaseId: id,
        },
        select: {
          id: true,
        },
      });

      if (invoices.length > 0) {
        const invoiceIds = invoices.map((invoice) => invoice.id);

        await tx.payment.deleteMany({
          where: {
            invoiceId: {
              in: invoiceIds,
            },
          },
        });

        await tx.invoiceItem.deleteMany({
          where: {
            invoiceId: {
              in: invoiceIds,
            },
          },
        });

        await tx.invoice.deleteMany({
          where: {
            id: {
              in: invoiceIds,
            },
          },
        });
      }

      await tx.task.deleteMany({
        where: {
          OR: [{ caseFromIntakeId: id }, { relatedCaseId: id }],
        },
      });

      await tx.case.delete({
        where: { id },
      });
    });

    res.status(200).json({
      success: true,
      stage: 'hard-delete',
      message: 'Case permanently deleted from database',
    });
  } catch (error: any) {
    console.error('Error deleting case:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete case',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
