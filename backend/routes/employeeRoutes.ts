import express, { Request, Response } from 'express';
import { authMiddleware, adminMiddleware } from './authRoutes';
import { hashPassword } from '../lib/auth';
import { prisma } from '../lib/prisma';
import { auditAdminAction } from '../lib/adminAudit';
import { generateSecurePassword, sendCredentialsEmail } from '../services/emailService';
import { hardDeleteEmployeeCascade } from '../lib/hardDelete';
import { withAuditDisabled } from '../lib/requestContext';

export const employeeRoutes = express.Router();

// Middleware for protecting routes
const protectedRoute = (req: Request, res: Response, next: Function) => {
  authMiddleware(req, res, () => {
    adminMiddleware(req, res, next);
  });
};

// ============================================================================
// Get All Employees
// ============================================================================
employeeRoutes.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const includeDeleted = req.user?.role === 'ADMIN';

    const employees = await prisma.employee.findMany({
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
        manager: {
          select: {
            user: {
              select: {
                fullName: true,
                email: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });

    // Transform to match frontend expectations
    const transformedEmployees = employees.map((emp) => ({
      id: emp.user.id,
      email: emp.user.email,
      fullName: emp.user.fullName,
      phone: emp.user.phone,
      jobTitle: emp.jobTitle,
      department: emp.department,
      managerId: emp.managerId,
      managerName: emp.manager?.user.fullName,
      isActive: emp.user.isActive,
      deletedAt: emp.user.deletedAt,
      isDeleted: Boolean(emp.user.deletedAt),
      createdAt: emp.user.createdAt,
    }));

    res.status(200).json({
      success: true,
      message: 'Employees fetched successfully',
      data: transformedEmployees,
    });
  } catch (error: any) {
    console.error('Error fetching employees:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch employees',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Employee productivity (server-side computed from real tasks) — replaces the
// old hardcoded 24/18/75% + static chart on the employee detail page.
// ============================================================================
employeeRoutes.get('/:id/productivity', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tasks = await prisma.task.findMany({
      where: { OR: [{ assigneeId: id }, { assignedToUserId: id }], deletedAt: null },
      select: { status: true, deadline: true, createdAt: true },
    });
    const now = new Date();
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const overdue = tasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && t.deadline < now).length;
    const completionRate = total ? Math.round((completed / total) * 100) : 0;

    // Last 7 days: created vs completed (completed proxied by COMPLETED tasks due that day).
    const weekly = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (6 - i));
      const day = d.toISOString().slice(0, 10);
      return {
        name: d.toLocaleDateString('en-US', { weekday: 'short' }),
        created: tasks.filter((t) => t.createdAt.toISOString().slice(0, 10) === day).length,
        completed: tasks.filter((t) => t.status === 'COMPLETED' && t.deadline.toISOString().slice(0, 10) === day).length,
      };
    });

    res.json({ success: true, data: { total, completed, inProgress, overdue, completionRate, weekly } });
  } catch (error: any) {
    console.error('Error computing employee productivity:', error);
    res.status(500).json({ success: false, message: 'Failed to compute productivity' });
  }
});

// ============================================================================
// Get Employee by ID
// ============================================================================
employeeRoutes.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const includeDeleted = req.user?.role === 'ADMIN';

    const employee = await prisma.employee.findFirst({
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
        manager: {
          select: {
            user: {
              select: {
                fullName: true,
                email: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found',
      });
    }

    const transformedEmployee = {
      id: employee.user.id,
      email: employee.user.email,
      fullName: employee.user.fullName,
      phone: employee.user.phone,
      jobTitle: employee.jobTitle,
      department: employee.department,
      managerId: employee.managerId,
      managerName: employee.manager?.user.fullName,
      isActive: employee.user.isActive,
      deletedAt: employee.user.deletedAt,
      isDeleted: Boolean(employee.user.deletedAt),
      createdAt: employee.user.createdAt,
    };

    res.status(200).json({
      success: true,
      message: 'Employee fetched successfully',
      data: transformedEmployee,
    });
  } catch (error: any) {
    console.error('Error fetching employee:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch employee',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Create Employee (Admin only)
// ============================================================================
employeeRoutes.post('/', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { email, fullName, phone, jobTitle, department, managerId } = req.body;

    // Validate input
    if (!email || !fullName || !jobTitle || !department || !managerId) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: email, fullName, jobTitle, department, managerId',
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

    // ✅ Step 2: Create User first with EMPLOYEE role (hardcoded)
    const user = await prisma.user.create({
      data: {
        email,
        fullName,
        phone: phone || null,
        password: hashedPassword, // ✅ Store HASHED password
        role: 'EMPLOYEE', // ✅ Hardcoded - always EMPLOYEE
        isActive: true,
      },
    });

    // ✅ Step 3: Create Employee with User's ID (shared PK pattern)
    const employee = await prisma.employee.create({
      data: {
        id: user.id, // Use the User's ID as Employee's ID
        jobTitle,
        department,
        managerId,
      },
      include: {
        user: true,
        manager: {
          include: {
            user: true,
          },
        },
      },
    });

    // ✅ Step 4: Send credentials email
    const emailSent = await sendCredentialsEmail(email, fullName, password, 'EMPLOYEE');

    await auditAdminAction('EMPLOYEE_CREATED', 'EMPLOYEE', employee.id, req.user?.userId, { email, fullName, jobTitle, department, managerId });

    res.status(201).json({
      success: true,
      message: 'Employee created successfully' + (emailSent ? ' and credentials sent via email' : ''),
      data: employee,
      emailSent,
    });
  } catch (error: any) {
    console.error('Error creating employee:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create employee',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Update Employee (Admin only)
// ============================================================================
employeeRoutes.put('/:id', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { fullName, phone, jobTitle, department, managerId, email } = req.body;

    if (email !== undefined) {
      return res.status(400).json({
        success: false,
        message: 'Email address cannot be changed from employee update endpoint',
      });
    }

    const employee = await prisma.employee.update({
      where: { id },
      data: {
        jobTitle: jobTitle || undefined,
        department: department || undefined,
        managerId: managerId || undefined,
        user: {
          update: {
            fullName: fullName || undefined,
            phone: phone || undefined,
          },
        },
      },
      include: {
        user: true,
        manager: true,
      },
    });

    await auditAdminAction('EMPLOYEE_UPDATED', 'EMPLOYEE', employee.id, req.user?.userId, { jobTitle, department, managerId, fullName, phone });

    res.status(200).json({
      success: true,
      message: 'Employee updated successfully',
      data: employee,
    });
  } catch (error: any) {
    console.error('Error updating employee:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update employee',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// ============================================================================
// Recover / Enable Employee Account (Admin only)
// ============================================================================
const recoverEmployeeAccount = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const employee = await prisma.employee.findUnique({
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

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found',
      });
    }

    if (!employee.user.deletedAt && employee.user.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Employee account is already active',
      });
    }

    await prisma.user.update({
      where: { id: employee.user.id },
      data: {
        isActive: true,
        deletedAt: null,
      },
    });

    return res.status(200).json({
      success: true,
      stage: 'recover',
      message: 'Employee account recovered and enabled successfully',
    });
  } catch (error: any) {
    console.error('Error recovering employee account:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to recover employee account',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

employeeRoutes.patch('/:id/recover', protectedRoute, recoverEmployeeAccount);
employeeRoutes.patch('/:id/enable', protectedRoute, recoverEmployeeAccount);

// ============================================================================
// Delete Employee (Admin only)
// ============================================================================
employeeRoutes.delete('/:id', protectedRoute, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const employee = await prisma.employee.findUnique({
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

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found',
      });
    }

    if (!employee.user.deletedAt) {
      await prisma.user.update({
        where: { id: employee.user.id },
        data: {
          isActive: false,
          deletedAt: new Date(),
        },
      });

      await auditAdminAction('EMPLOYEE_SOFT_DELETED', 'EMPLOYEE', id, req.user?.userId, { fullName: employee.user.fullName });

      return res.status(200).json({
        success: true,
        stage: 'soft-delete',
        message:
          'Employee marked as deleted. Delete again to permanently remove this employee record.',
      });
    }

    await withAuditDisabled(async () => {
      await prisma.$transaction(
        async (tx) => {
          await hardDeleteEmployeeCascade(tx, id);
        },
        {
          maxWait: 10_000,
          timeout: 300_000,
        }
      );
    });

    res.status(200).json({
      success: true,
      stage: 'hard-delete',
      message: 'Employee and related system data permanently deleted from database',
    });
  } catch (error: any) {
    console.error('Error deleting employee:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete employee',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
