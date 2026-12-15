import express, { Request, Response } from 'express';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { hashPassword } from '../lib/auth';
import { prisma } from '../lib/prisma';
import { auditAdminAction } from '../lib/adminAudit';
import { generateSecurePassword, sendCredentialsEmail } from '../services/emailService';
import {
  createAutoEmployeeWithUser,
  getManagerEmployees,
  getManagerDashboardOverview,
  getManagerEmployeePerformance,
} from '../services/employeeService';
import { getManagerTeams, getOrCreateDefaultTeam } from '../services/teamService';
import { hardDeleteManagerCascade } from '../lib/hardDelete';
import { withAuditDisabled } from '../lib/requestContext';

export const managerRoutes = express.Router();

// Middleware for protecting routes
const protectedRoute = (req: Request, res: Response, next: Function) => {
  authMiddleware(req, res, () => {
    adminMiddleware(req, res, next);
  });
};

const managerOnlyRoute = (req: Request, res: Response, next: Function) => {
  authMiddleware(req, res, () => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (req.user.role !== 'MANAGER') {
      return res.status(403).json({
        success: false,
        message: 'Manager access required',
      });
    }

    next();
  });
};

// ============================================================================
// Get All Managers
// ============================================================================
managerRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const includeDeleted = req.user?.role === 'ADMIN';

    const managers = await prisma.manager.findMany({
      where: includeDeleted
        ? undefined
        : {
            user: {
              deletedAt: null,
            },
          },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
            createdAt: true,
            deletedAt: true,
          },
        },
        managedEmployees: {
          select: {
            id: true,
            jobTitle: true,
            department: true,
            user: {
              select: {
                deletedAt: true,
              },
            },
          },
        },
      },
    });

    // Transform to match frontend expectations
    const transformedManagers = managers.map((mgr) => ({
      id: mgr.user.id,
      email: mgr.user.email,
      fullName: mgr.user.fullName,
      phone: mgr.user.phone,
      department: mgr.department,
      teamSize:
        (mgr.managedEmployees || []).filter((emp) => !emp.user.deletedAt).length ||
        0,
      team: (mgr.managedEmployees || [])
        .filter((emp) => !emp.user.deletedAt)
        .map((emp) => ({
        id: emp.id,
        jobTitle: emp.jobTitle,
        department: emp.department,
        })),
      isActive: mgr.user.isActive,
      deletedAt: mgr.user.deletedAt,
      isDeleted: Boolean(mgr.user.deletedAt),
      createdAt: mgr.user.createdAt,
    }));

    res.status(200).json({
      success: true,
      message: 'Managers fetched successfully',
      data: transformedManagers,
    });
  } catch (error: any) {
    console.error('Error fetching managers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch managers',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Current Manager Dashboard Overview
// ============================================================================
managerRoutes.get('/me/dashboard', managerOnlyRoute, async (req: Request, res: Response) => {
  try {
    const managerId = req.user!.userId;
    const overview = await getManagerDashboardOverview(managerId);

    return res.status(200).json({
      success: true,
      message: 'Manager dashboard fetched successfully',
      data: overview,
    });
  } catch (error: any) {
    console.error('Error fetching manager dashboard:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch manager dashboard',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Current Manager Teams
// ============================================================================
managerRoutes.get('/me/teams', managerOnlyRoute, async (req: Request, res: Response) => {
  try {
    const managerId = req.user!.userId;

    let teams = await getManagerTeams(managerId);
    if (teams.length === 0) {
      await getOrCreateDefaultTeam(managerId);
      teams = await getManagerTeams(managerId);
    }

    return res.status(200).json({
      success: true,
      message: 'Manager teams fetched successfully',
      data: teams,
      count: teams.length,
    });
  } catch (error: any) {
    console.error('Error fetching manager teams:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch manager teams',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Current Manager Employees
// ============================================================================
managerRoutes.get('/me/employees', managerOnlyRoute, async (req: Request, res: Response) => {
  try {
    const managerId = req.user!.userId;
    const { teamId } = req.query;

    if (teamId !== undefined && typeof teamId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'teamId must be a string when provided',
      });
    }

    const employees = await getManagerEmployees(managerId, teamId as string | undefined);

    return res.status(200).json({
      success: true,
      message: 'Manager employees fetched successfully',
      data: employees,
      count: employees.length,
    });
  } catch (error: any) {
    console.error('Error fetching manager employees:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch manager employees',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Detailed Performance For One Manager Employee
// ============================================================================
managerRoutes.get('/me/employees/:employeeId/performance', managerOnlyRoute, async (req: Request, res: Response) => {
  try {
    const managerId = req.user!.userId;
    const { employeeId } = req.params;

    const performance = await getManagerEmployeePerformance(managerId, employeeId);

    return res.status(200).json({
      success: true,
      message: 'Employee performance fetched successfully',
      data: performance,
    });
  } catch (error: any) {
    console.error('Error fetching manager employee performance:', error);

    if (error?.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message || 'Failed to fetch employee performance',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch employee performance',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Send Direct Message to One Manager Employee
// ============================================================================
managerRoutes.post('/me/employees/:employeeId/messages', managerOnlyRoute, async (req: Request, res: Response) => {
  try {
    const managerId = req.user!.userId;
    const { employeeId } = req.params;
    const { content, priority, actionUrl, caseId } = req.body || {};

    if (!employeeId || typeof employeeId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'employeeId is required',
      });
    }

    if (!content || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Message content is required',
      });
    }

    if (!caseId || typeof caseId !== 'string' || !caseId.trim()) {
      return res.status(400).json({
        success: false,
        message: 'caseId is required when sending manager messages',
      });
    }

    const trimmedContent = content.trim();
    const trimmedCaseId = caseId.trim();

    if (trimmedContent.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Message content must be 2000 characters or less',
      });
    }

    const validPriorities = ['HIGH', 'NORMAL', 'LOW'] as const;
    const normalizedPriority =
      typeof priority === 'string' &&
      validPriorities.includes(priority as (typeof validPriorities)[number])
        ? (priority as (typeof validPriorities)[number])
        : 'NORMAL';

    const managerEmployee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        managerId,
      },
      select: {
        id: true,
        user: {
          select: {
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!managerEmployee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found for current manager',
      });
    }

    const managerUser = await prisma.user.findUnique({
      where: { id: managerId },
      select: {
        fullName: true,
      },
    });

    const managerName = managerUser?.fullName || 'Manager';

    const managedCase = await prisma.case.findFirst({
      where: {
        id: trimmedCaseId,
        deletedAt: null,
        OR: [
          { supervisorManagerId: managerId },
          { createdByManagerId: managerId },
        ],
      },
      select: {
        id: true,
        caseNumber: true,
        assignedEmployeeId: true,
        assignedEmployees: {
          where: {
            employeeId,
          },
          select: {
            id: true,
          },
        },
      },
    });

    if (!managedCase) {
      return res.status(403).json({
        success: false,
        message: 'Case not found in current manager scope',
      });
    }

    const employeeIsOnCase =
      managedCase.assignedEmployeeId === employeeId ||
      managedCase.assignedEmployees.length > 0;

    if (!employeeIsOnCase) {
      return res.status(403).json({
        success: false,
        message:
          'Selected employee is not assigned to the specified case. Link message to a case where this employee is assigned.',
      });
    }

    const caseMessage = await prisma.caseMessage.create({
      data: {
        caseId: managedCase.id,
        authorId: managerId,
        content: trimmedContent,
        isInternal: true,
      },
    });

    await prisma.case.update({
      where: {
        id: managedCase.id,
      },
      data: {
        messageCount: {
          increment: 1,
        },
      },
    });

    const notification = await prisma.notification.create({
      data: {
        userId: managerEmployee.id,
        type: 'CASE_UPDATE',
        title: `Case ${managedCase.caseNumber}: message from ${managerName}`,
        description: trimmedContent,
        relatedEntityType: 'CASE',
        relatedEntityId: managedCase.id,
        actionUrl:
          typeof actionUrl === 'string' && actionUrl.trim()
            ? actionUrl.trim()
            : `/workspace/messages?caseId=${managedCase.id}`,
        priority: normalizedPriority,
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'MANAGER_MESSAGE_SENT',
        entityType: 'EMPLOYEE',
        entityId: managerEmployee.id,
        performedById: managerId,
        details: JSON.stringify({
          employeeId: managerEmployee.id,
          employeeEmail: managerEmployee.user.email,
          priority: normalizedPriority,
          notificationId: notification.id,
          caseId: managedCase.id,
          caseNumber: managedCase.caseNumber,
          caseMessageId: caseMessage.id,
        }),
        timestamp: new Date(),
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Case-linked message sent to employee successfully',
      data: {
        notificationId: notification.id,
        employeeId: managerEmployee.id,
        caseId: managedCase.id,
        caseNumber: managedCase.caseNumber,
        caseMessageId: caseMessage.id,
      },
    });
  } catch (error: any) {
    console.error('Error sending manager message:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to send message to employee',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Auto-Create Manager Team Member
// ============================================================================
managerRoutes.post('/me/employees/auto-create', managerOnlyRoute, async (req: Request, res: Response) => {
  try {
    const managerId = req.user!.userId;
    const { department, teamId } = req.body || {};

    if (department !== undefined && typeof department !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'department must be a string when provided',
      });
    }

    if (teamId !== undefined && typeof teamId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'teamId must be a string when provided',
      });
    }

    const result = await createAutoEmployeeWithUser({
      managerId,
      department,
      teamId,
    });

    return res.status(201).json({
      success: true,
      message: 'Auto team member created successfully',
      data: {
        id: result.employee.id,
        name: result.user.fullName,
        email: result.user.email,
        jobTitle: result.employee.jobTitle,
        department: result.employee.department,
        isAutoCreated: result.employee.isAutoCreated,
        teamId: result.employee.teamId,
      },
    });
  } catch (error: any) {
    console.error('Error auto-creating manager employee:', error);

    if (error?.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message || 'Failed to auto-create team member',
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Failed to auto-create team member',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Get Manager by ID
// ============================================================================
managerRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const includeDeleted = req.user?.role === 'ADMIN';

    const manager = await prisma.manager.findFirst({
      where: {
        id,
        ...(includeDeleted
          ? {}
          : {
              user: {
                deletedAt: null,
              },
            }),
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
            createdAt: true,
            deletedAt: true,
          },
        },
        managedEmployees: {
          select: {
            id: true,
            jobTitle: true,
            department: true,
            user: {
              select: {
                deletedAt: true,
              },
            },
          },
        },
      },
    });

    if (!manager) {
      return res.status(404).json({
        success: false,
        message: 'Manager not found',
      });
    }

    const transformedManager = {
      id: manager.user.id,
      email: manager.user.email,
      fullName: manager.user.fullName,
      phone: manager.user.phone,
      department: manager.department,
      teamSize:
        (manager.managedEmployees || []).filter((emp) => !emp.user.deletedAt).length ||
        0,
      team: (manager.managedEmployees || [])
        .filter((emp) => !emp.user.deletedAt)
        .map((emp) => ({
        id: emp.id,
        jobTitle: emp.jobTitle,
        department: emp.department,
        })),
      isActive: manager.user.isActive,
      deletedAt: manager.user.deletedAt,
      isDeleted: Boolean(manager.user.deletedAt),
      createdAt: manager.user.createdAt,
    };

    res.status(200).json({
      success: true,
      message: 'Manager fetched successfully',
      data: transformedManager,
    });
  } catch (error: any) {
    console.error('Error fetching manager:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch manager',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Manager overview (server-side computed) — team, performance, tasks, and
// supervised cases from real data. Replaces the hardcoded demo sections on the
// admin Manager detail page.
// ============================================================================
managerRoutes.get('/:id/overview', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const employees = await prisma.employee.findMany({
      where: { managerId: id, user: { deletedAt: null } },
      select: { id: true, jobTitle: true, user: { select: { fullName: true, isActive: true } } },
    });
    const teamIds = employees.map((e) => e.id);
    const empName = new Map(employees.map((e) => [e.id, e.user.fullName]));

    const tasks = teamIds.length
      ? await prisma.task.findMany({
          where: { assigneeId: { in: teamIds }, deletedAt: null },
          select: { id: true, title: true, status: true, deadline: true, createdAt: true, assigneeId: true },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    const cases = await prisma.case.findMany({
      where: { supervisorManagerId: id, deletedAt: null },
      select: {
        id: true,
        caseNumber: true,
        title: true,
        court: true,
        status: true,
        assignedEmployee: { select: { user: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });

    const now = new Date();
    const assigned = tasks.length;
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const completionRate = assigned ? Math.round((completed / assigned) * 100) : 0;
    const weekly = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (6 - i));
      const day = d.toISOString().slice(0, 10);
      return {
        name: d.toLocaleDateString('en-US', { weekday: 'short' }),
        tasks: tasks.filter((t) => t.createdAt.toISOString().slice(0, 10) === day).length,
      };
    });

    res.json({
      success: true,
      data: {
        team: employees.map((e) => ({
          id: e.id,
          name: e.user.fullName,
          jobTitle: e.jobTitle,
          status: e.user.isActive ? 'active' : 'inactive',
        })),
        performance: { assigned, completed, completionRate, weekly },
        tasks: tasks.slice(0, 6).map((t) => ({
          id: t.id,
          title: t.title,
          assigneeName: empName.get(t.assigneeId) || '',
          status: t.status,
        })),
        cases: cases.map((c) => ({
          id: c.id,
          caseNumber: c.caseNumber,
          title: c.title,
          court: c.court,
          status: c.status,
          employeeName: c.assignedEmployee?.user?.fullName || '',
        })),
      },
    });
  } catch (error: any) {
    console.error('Error computing manager overview:', error);
    res.status(500).json({ success: false, message: 'Failed to compute manager overview' });
  }
});

// ============================================================================
// Create Manager (Admin only)
// ============================================================================
managerRoutes.post('/', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { email, fullName, phone, department } = req.body;

    // Validate input
    if (!email || !fullName || !department) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: email, fullName, department',
      });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
      });
    }

    // ✅ Step 1: Generate secure password
    const password = generateSecurePassword();

    // ✅ Step 1b: Hash password for secure storage
    const hashedPassword = await hashPassword(password);

    // ✅ Step 2: Create User with MANAGER role (hardcoded)
    const user = await prisma.user.create({
      data: {
        email,
        fullName,
        phone: phone || null,
        password: hashedPassword, // ✅ Store HASHED password
        role: 'MANAGER', // ✅ Hardcoded - always MANAGER
        isActive: true,
      },
    });

    // ✅ Step 3: Create Manager with User's ID
    const manager = await prisma.manager.create({
      data: {
        id: user.id, // Use the user's ID as manager ID (shared PK)
        department,
        // parentManagerId is optional and defaults to null if not included
      },
      include: {
        user: true,
        managedEmployees: true,
      },
    });

    // ✅ Step 4: Send credentials email
    const emailSent = await sendCredentialsEmail(email, fullName, password, 'MANAGER');

    await auditAdminAction('MANAGER_CREATED', 'MANAGER', manager.id, req.user?.userId, { email, fullName, department });

    res.status(201).json({
      success: true,
      message: 'Manager created successfully' + (emailSent ? ' and credentials sent via email' : ''),
      data: manager,
      emailSent,
    });
  } catch (error: any) {
    console.error('Error creating manager:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create manager',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Update Manager (Admin only)
// ============================================================================
managerRoutes.put('/:id', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { fullName, phone, department, email } = req.body;

    if (email !== undefined) {
      return res.status(400).json({
        success: false,
        message: 'Email address cannot be changed from manager update endpoint',
      });
    }

    const manager = await prisma.manager.update({
      where: { id },
      data: {
        department: department || undefined,
        user: {
          update: {
            fullName: fullName || undefined,
            phone: phone || undefined,
          },
        },
      },
      include: {
        user: true,
        managedEmployees: true,
      },
    });

    await auditAdminAction('MANAGER_UPDATED', 'MANAGER', manager.id, req.user?.userId, { department, fullName, phone });

    res.status(200).json({
      success: true,
      message: 'Manager updated successfully',
      data: manager,
    });
  } catch (error: any) {
    console.error('Error updating manager:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update manager',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Recover / Enable Manager Account (Admin only)
// ============================================================================
const recoverManagerAccount = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const manager = await prisma.manager.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            deletedAt: true,
            isActive: true,
          },
        },
      },
    });

    if (!manager) {
      return res.status(404).json({
        success: false,
        message: 'Manager not found',
      });
    }

    if (!manager.user.deletedAt && manager.user.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Manager account is already active',
      });
    }

    await prisma.user.update({
      where: { id: manager.user.id },
      data: {
        isActive: true,
        deletedAt: null,
      },
    });

    return res.status(200).json({
      success: true,
      stage: 'recover',
      message: 'Manager account recovered and enabled successfully',
    });
  } catch (error: any) {
    console.error('Error recovering manager account:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to recover manager account',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

managerRoutes.patch('/:id/recover', protectedRoute, recoverManagerAccount);
managerRoutes.patch('/:id/enable', protectedRoute, recoverManagerAccount);

// ============================================================================
// Delete Manager (Admin only)
// ============================================================================
managerRoutes.delete('/:id', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const manager = await prisma.manager.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            deletedAt: true,
          },
        },
      },
    });

    if (!manager) {
      return res.status(404).json({
        success: false,
        message: 'Manager not found',
      });
    }

    if (!manager.user.deletedAt) {
      await prisma.user.update({
        where: { id: manager.user.id },
        data: {
          isActive: false,
          deletedAt: new Date(),
        },
      });

      await auditAdminAction('MANAGER_SOFT_DELETED', 'MANAGER', id, req.user?.userId, { fullName: manager.user.fullName });

      return res.status(200).json({
        success: true,
        stage: 'soft-delete',
        message:
          'Manager marked as deleted. Delete again to permanently remove this manager record.',
      });
    }

    await withAuditDisabled(async () => {
      await prisma.$transaction(
        async (tx) => {
          await hardDeleteManagerCascade(tx, id);
        },
        {
          maxWait: 10_000,
          timeout: 600_000,
        }
      );
    });

    res.status(200).json({
      success: true,
      stage: 'hard-delete',
      message: 'Manager and related team system data permanently deleted from database',
    });
  } catch (error: any) {
    console.error('Error deleting manager:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete manager',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
