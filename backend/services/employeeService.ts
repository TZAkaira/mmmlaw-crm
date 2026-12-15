import { prisma } from '../lib/prisma';
import { hashPassword } from '../lib/auth';
import { getOrCreateDefaultTeam, validateManagerOwnsTeam } from './teamService';

// ============================================================================
// Auto Employee Creation
// ============================================================================

interface AutoEmployeePayload {
  managerId: string;
  department?: string;
  teamId?: string;
}

/**
 * Create auto-employee with User account for a manager
 * - Checks if auto-employee already exists to prevent duplication
 * - Generates email: auto-employee-{managerId}-{timestamp}@firm.local
 * - Generates temporary password
 * - Creates User + Employee record in transaction
 * - Returns created employee with user info
 */
export async function createAutoEmployeeWithUser(payload: AutoEmployeePayload) {
  const { managerId, department = 'Unassigned', teamId } = payload;

  // ========================================================================
  // 1. Verify Manager Exists
  // ========================================================================
  const manager = await prisma.manager.findUnique({
    where: { id: managerId },
  });

  if (!manager) {
    throw {
      status: 404,
      message: `Manager not found: ${managerId}`,
    };
  }

  // ========================================================================
  // 1.1 Resolve team scope for auto-created employee
  // ========================================================================
  let resolvedTeam = await getOrCreateDefaultTeam(managerId);

  if (teamId) {
    await validateManagerOwnsTeam(managerId, teamId);
    resolvedTeam = await prisma.team.findUniqueOrThrow({
      where: { id: teamId },
    });
  }

  // ========================================================================
  // 2. Check for Existing Auto-Employee (Prevent Duplication)
  // ========================================================================
  const existingAutoEmployee = await prisma.employee.findFirst({
    where: {
      managerId,
      isAutoCreated: true,
      teamId: resolvedTeam.id,
      user: {
        deletedAt: null,
      },
    },
  });

  if (existingAutoEmployee) {
    throw {
      status: 409,
      message: `Auto-employee already exists for team ${resolvedTeam.name}`,
      employeeId: existingAutoEmployee.id,
    };
  }

  // ========================================================================
  // 3. Generate Email & Password
  // ========================================================================
  const timestamp = Date.now();
  const autoEmail = `auto-employee-${managerId}-${timestamp}@firm.local`;
  const tempPassword = `TempPass${timestamp.toString().slice(-6)}!`;
  const hashedPassword = await hashPassword(tempPassword);

  // ========================================================================
  // 4. Create User + Employee in Transaction
  // ========================================================================
  const result = await prisma.$transaction(async (tx) => {
    // Create User
    const user = await tx.user.create({
      data: {
        email: autoEmail,
        password: hashedPassword,
        fullName: `Attorney (Auto-Created)`,
        role: 'EMPLOYEE',
        isActive: true,
      },
    });

    // Create Employee with same ID
    const employee = await tx.employee.create({
      data: {
        id: user.id,
        jobTitle: 'Attorney (Auto-Created)',
        department,
        specializations: [],
        employmentType: 'FULL_TIME',
        isAutoCreated: true,
        joinDate: new Date(),
        managerId,
        teamId: resolvedTeam.id,
      },
    });

    return { user, employee };
  });

  return result;
}

// ============================================================================
// Get Manager's Employees
// ============================================================================

/**
 * Get all employees for a manager including auto-created flag
 * - Returns list of employees with isAutoCreated badge
 * - Useful for employee selection modal
 */
export async function getManagerEmployees(managerId: string, teamId?: string) {
  const employees = await prisma.employee.findMany({
    where: {
      managerId,
      ...(teamId ? { teamId } : {}),
      user: {
        deletedAt: null,
      },
    },
    select: {
      id: true,
      jobTitle: true,
      department: true,
      specializations: true,
      isAutoCreated: true,
      teamId: true,
      joinDate: true,
      user: {
        select: {
          email: true,
          fullName: true,
          phone: true,
          isActive: true,
        },
      },
    },
    orderBy: [
      { isAutoCreated: 'desc' }, // Auto-created first
      { createdAt: 'desc' },
    ],
  });

  const employeeIds = employees.map((emp) => emp.id);

  const taskCountsByStatus =
    employeeIds.length > 0
      ? await prisma.task.groupBy({
          by: ['assigneeId', 'status'],
          where: {
            assigneeId: { in: employeeIds },
            deletedAt: null,
          },
          _count: {
            _all: true,
          },
        })
      : [];

  const statsMap = new Map<string, { total: number; completed: number }>();

  for (const row of taskCountsByStatus) {
    const current = statsMap.get(row.assigneeId) || { total: 0, completed: 0 };
    const count = row._count._all;

    if (row.status !== 'CANCELLED') {
      current.total += count;
    }

    if (row.status === 'COMPLETED') {
      current.completed += count;
    }

    statsMap.set(row.assigneeId, current);
  }

  return employees.map((emp) => {
    const stats = statsMap.get(emp.id) || { total: 0, completed: 0 };
    const productivity =
      stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

    return {
      id: emp.id,
      name: emp.user.fullName,
      email: emp.user.email,
      phone: emp.user.phone,
      jobTitle: emp.jobTitle,
      department: emp.department,
      isActive: emp.user.isActive,
      status: emp.user.isActive ? 'active' : 'inactive',
      joinDate: emp.joinDate,
      productivity,
      tasksCompleted: stats.completed,
      tasksTotal: stats.total,
      isAutoCreated: emp.isAutoCreated,
      teamId: emp.teamId,
    };
  });
}

// ============================================================================
// Manager Dashboard Overview
// ============================================================================

/**
 * Aggregates manager dashboard summary and ranked team members.
 * Productivity is computed as completed / (completed + open) tasks.
 */
export async function getManagerDashboardOverview(managerId: string) {
  const employees = await prisma.employee.findMany({
    where: {
      managerId,
      user: {
        deletedAt: null,
      },
    },
    select: {
      id: true,
      jobTitle: true,
      department: true,
      user: {
        select: {
          fullName: true,
          isActive: true,
        },
      },
    },
  });

  const employeeIds = employees.map((emp) => emp.id);

  const taskCountsByStatus =
    employeeIds.length > 0
      ? await prisma.task.groupBy({
          by: ['assigneeId', 'status'],
          where: {
            assigneeId: { in: employeeIds },
            deletedAt: null,
          },
          _count: {
            _all: true,
          },
        })
      : [];

  const overdueTasks =
    employeeIds.length > 0
      ? await prisma.task.count({
          where: {
            assigneeId: { in: employeeIds },
            deletedAt: null,
            deadline: { lt: new Date() },
            status: {
              in: ['PENDING', 'IN_PROGRESS', 'DELAYED'],
            },
          },
        })
      : 0;

  const statsMap = new Map<
    string,
    {
      completed: number;
      open: number;
    }
  >();

  for (const row of taskCountsByStatus) {
    const current = statsMap.get(row.assigneeId) || {
      completed: 0,
      open: 0,
    };
    const count = row._count._all;

    if (row.status === 'COMPLETED') {
      current.completed += count;
    } else if (row.status !== 'CANCELLED') {
      current.open += count;
    }

    statsMap.set(row.assigneeId, current);
  }

  const teamMembers = employees
    .map((emp) => {
      const stats = statsMap.get(emp.id) || { completed: 0, open: 0 };
      const totalTracked = stats.completed + stats.open;
      const productivity =
        totalTracked > 0
          ? Math.round((stats.completed / totalTracked) * 100)
          : 0;

      return {
        id: emp.id,
        name: emp.user.fullName,
        role: emp.jobTitle,
        department: emp.department,
        isActive: emp.user.isActive,
        productivity,
        tasksCompleted: stats.completed,
        tasksActive: stats.open,
      };
    })
    .sort((a, b) => {
      if (b.productivity !== a.productivity) {
        return b.productivity - a.productivity;
      }
      return b.tasksActive - a.tasksActive;
    });

  const totalEmployees = employees.length;
  const activeEmployees = teamMembers.filter((member) => member.isActive).length;
  const tasksCompleted = teamMembers.reduce(
    (sum, member) => sum + member.tasksCompleted,
    0
  );
  const teamProductivity =
    totalEmployees > 0
      ? Math.round(
          teamMembers.reduce((sum, member) => sum + member.productivity, 0) /
            totalEmployees
        )
      : 0;

  return {
    summary: {
      teamSize: totalEmployees,
      activeEmployees,
      teamProductivity,
      tasksCompleted,
      overdueTasks,
    },
    teamMembers,
  };
}

// ============================================================================
// Manager Employee Performance Details
// ============================================================================

/**
 * Returns detailed performance view for one manager-owned employee.
 */
export async function getManagerEmployeePerformance(
  managerId: string,
  employeeId: string
) {
  const employee = await prisma.employee.findFirst({
    where: {
      id: employeeId,
      managerId,
      user: {
        deletedAt: null,
      },
    },
    select: {
      id: true,
      jobTitle: true,
      department: true,
      joinDate: true,
      user: {
        select: {
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
        },
      },
    },
  });

  if (!employee) {
    throw {
      status: 404,
      message: 'Employee not found for current manager',
    };
  }

  const taskWhere = {
    assigneeId: employeeId,
    deletedAt: null,
  } as const;

  const [taskCountsByStatus, overdueTasks, completedTaskDurations, recentTasks, attendanceRows, closedCases] =
    await Promise.all([
      prisma.task.groupBy({
        by: ['status'],
        where: taskWhere,
        _count: {
          _all: true,
        },
      }),
      prisma.task.count({
        where: {
          ...taskWhere,
          deadline: { lt: new Date() },
          status: {
            in: ['PENDING', 'IN_PROGRESS', 'DELAYED'],
          },
        },
      }),
      prisma.task.findMany({
        where: {
          ...taskWhere,
          status: 'COMPLETED',
          completedDate: { not: null },
        },
        select: {
          createdDate: true,
          completedDate: true,
          deadline: true,
        },
      }),
      prisma.task.findMany({
        where: taskWhere,
        select: {
          id: true,
          title: true,
          status: true,
          deadline: true,
          completedDate: true,
          createdDate: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: 8,
      }),
      prisma.attendance.findMany({
        where: {
          employeeId,
        },
        select: {
          status: true,
        },
      }),
      prisma.case.count({
        where: {
          deletedAt: null,
          status: 'CLOSED',
          OR: [
            { assignedEmployeeId: employeeId },
            {
              assignedEmployees: {
                some: {
                  employeeId,
                },
              },
            },
          ],
        },
      }),
    ]);

  const statusCounts = {
    completed: 0,
    pending: 0,
    inProgress: 0,
    delayed: 0,
    cancelled: 0,
  };

  for (const row of taskCountsByStatus) {
    const count = row._count._all;
    if (row.status === 'COMPLETED') statusCounts.completed = count;
    if (row.status === 'PENDING') statusCounts.pending = count;
    if (row.status === 'IN_PROGRESS') statusCounts.inProgress = count;
    if (row.status === 'DELAYED') statusCounts.delayed = count;
    if (row.status === 'CANCELLED') statusCounts.cancelled = count;
  }

  const openTasks =
    statusCounts.pending + statusCounts.inProgress + statusCounts.delayed;
  const trackedTasks = statusCounts.completed + openTasks;
  const productivity =
    trackedTasks > 0
      ? Math.round((statusCounts.completed / trackedTasks) * 100)
      : 0;

  const onTimeCompleted = completedTaskDurations.filter(
    (task) => task.completedDate && task.completedDate <= task.deadline
  ).length;
  const qualityScore =
    completedTaskDurations.length > 0
      ? Math.round((onTimeCompleted / completedTaskDurations.length) * 100)
      : 0;

  const totalCompletionDays = completedTaskDurations.reduce((sum, task) => {
    if (!task.completedDate) return sum;
    const diffMs = task.completedDate.getTime() - task.createdDate.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    return sum + Math.max(0, diffDays);
  }, 0);

  const averageTimeToCompleteDays =
    completedTaskDurations.length > 0
      ? Number((totalCompletionDays / completedTaskDurations.length).toFixed(1))
      : null;

  const attendancePresentStates = new Set(['PRESENT', 'LATE', 'HALF_DAY']);
  const attendedCount = attendanceRows.filter((row) =>
    attendancePresentStates.has(row.status)
  ).length;
  const attendanceRate =
    attendanceRows.length > 0
      ? Math.round((attendedCount / attendanceRows.length) * 100)
      : 0;

  return {
    employee: {
      id: employee.id,
      name: employee.user.fullName,
      role: employee.jobTitle,
      email: employee.user.email,
      phone: employee.user.phone,
      department: employee.department,
      joinDate: employee.joinDate,
      isActive: employee.user.isActive,
    },
    metrics: {
      productivity,
      tasksCompleted: statusCounts.completed,
      tasksPending: openTasks,
      tasksOverdue: overdueTasks,
      averageTimeToCompleteDays,
      qualityScore,
      attendanceRate,
      casesClosed: closedCases,
    },
    recentTasks: recentTasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      dueDate: task.deadline,
      completedDate: task.completedDate,
      createdDate: task.createdDate,
    })),
  };
}

// ============================================================================
// Validate Manager Ownership
// ============================================================================

/**
 * Verify that user only assigns their own employees to cases
 * - Prevents unauthorized employee assignment
 * - Used before creating CaseAssignments
 */
export async function validateManagerOwnsEmployees(
  managerId: string,
  employeeIds: string[]
) {
  const employees = await prisma.employee.findMany({
    where: {
      id: { in: employeeIds },
      managerId,
    },
  });

  if (employees.length !== employeeIds.length) {
    throw {
      status: 403,
      message: `You can only assign your own employees. ${employees.length}/${employeeIds.length} employees belong to you.`,
    };
  }

  return true;
}

// ============================================================================
// Get Employee Dashboard Data
// ============================================================================

/**
 * Get cases assigned to an employee
 * - Used by EmployeeDashboard
 * - Returns case list with assignment info
 */
export async function getEmployeeAssignedCases(employeeId: string) {
  const cases = await prisma.case.findMany({
    where: {
      assignedEmployees: {
        some: {
          employeeId,
        },
      },
    },
    include: {
      assignedEmployees: {
        where: { employeeId },
        select: {
          id: true,
          role: true,
          assignedAt: true,
          assignedByManagerId: true,
        },
      },
      client: {
        select: {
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
    },
  });

  return cases;
}
