import { prisma } from '../lib/prisma';
import { Prisma, IntakeLifecycleEventType } from '@prisma/client';
import { getOrCreateDefaultTeam, validateManagerOwnsTeam } from './teamService';
import { emitNotification } from './notificationService';
import { bgSync } from './calendarSync';

// ============================================================================
// Intake Service - Business Logic Layer
// ============================================================================
// Handles all business logic for the intake workflow
// Manages state transitions, validation, and case creation

export type ManagerIntakeTab =
  | 'needs_review'
  | 'active'
  | 'completed'
  | 'deferred'
  | 'rejected'
  | 'escalated'
  | 'history';

export type ManagerStatsPeriod = 'all' | '30d' | '90d';

const managerIntakeInclude = {
  client: {
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
    },
  },
  assignedToManager: {
    select: {
      id: true,
      email: true,
      fullName: true,
    },
  },
  previousManager: {
    select: {
      id: true,
      email: true,
      fullName: true,
    },
  },
  reviewedByAdmin: {
    select: {
      id: true,
      email: true,
      fullName: true,
    },
  },
  createdCase: {
    select: {
      id: true,
      caseNumber: true,
      status: true,
      assignedEmployees: {
        select: {
          role: true,
          employee: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
      },
    },
  },
  lifecycleEvents: {
    include: {
      performedBy: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
    orderBy: {
      occurredAt: 'asc' as const,
    },
  },
} satisfies Prisma.IntakeRequestInclude;

function buildCreatedAtFilter(period: ManagerStatsPeriod) {
  if (period === 'all') {
    return undefined;
  }

  const days = Number.parseInt(period, 10);
  return {
    gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000),
  } satisfies Prisma.DateTimeFilter;
}

function buildHistoricalManagerWhere(
  managerId: string,
  createdAt?: Prisma.DateTimeFilter
): Prisma.IntakeRequestWhereInput {
  const where: Prisma.IntakeRequestWhereInput = {
    OR: [
      { assignedToManagerId: managerId },
      { previousManagerId: managerId },
      {
        lifecycleEvents: {
          some: {
            eventType: 'ASSIGNED_TO_MANAGER',
            metadata: {
              contains: `"managerId":"${managerId}"`,
            },
          },
        },
      },
      {
        lifecycleEvents: {
          some: {
            eventType: 'ASSIGNED_TO_MANAGER',
            metadata: {
              contains: `"deferredFromManagerId":"${managerId}"`,
            },
          },
        },
      },
    ],
  };

  if (createdAt) {
    where.createdAt = createdAt;
  }

  return where;
}

/**
 * Generate unique case number from intake
 * Format: CAS-YYYY-XXXXX (e.g., CAS-2024-00001)
 */
async function generateCaseNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.case.count({
    where: {
      caseNumber: {
        startsWith: `CAS-${year}-`,
      },
    },
  });

  const nextNumber = String(count + 1).padStart(5, '0');
  return `CAS-${year}-${nextNumber}`;
}

/**
 * Calculate review deadline based on priority
 * SLA (Service Level Agreement):
 * - URGENT: 4 hours
 * - HIGH: 24 hours
 * - MEDIUM: 24 hours
 * - LOW: 48 hours
 */
function calculateReviewDeadline(
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW'
): Date {
  const now = new Date();
  const slaMap: Record<string, number> = {
    URGENT: 4,
    HIGH: 24,
    MEDIUM: 24,
    LOW: 48,
  };

  const hours = slaMap[priority] || 48;
  const deadline = new Date(now.getTime() + hours * 60 * 60 * 1000);
  return deadline;
}

/**
 * Map intake case type to Case model type enum
 * Intake types: Commercial, Labor, Corporate, Litigation, Family, Other
 * Case types: CRIMINAL, CIVIL, CORPORATE, LABOR, REAL_ESTATE, FAMILY, OTHER
 */
function mapIntakeCaseTypeToCase(intakeCaseType: string): 'CRIMINAL' | 'CIVIL' | 'CORPORATE' | 'LABOR' | 'REAL_ESTATE' | 'FAMILY' | 'OTHER' {
  const typeMap: Record<string, 'CRIMINAL' | 'CIVIL' | 'CORPORATE' | 'LABOR' | 'REAL_ESTATE' | 'FAMILY' | 'OTHER'> = {
    'Commercial': 'CIVIL',
    'Labor': 'LABOR',
    'Corporate': 'CORPORATE',
    'Litigation': 'CIVIL',
    'Family': 'FAMILY',
    'Other': 'OTHER',
  };

  return typeMap[intakeCaseType] || 'OTHER';
}

/**
 * Create a lifecycle event for intake tracking.
 * Accepts either the main prisma client or a transaction client.
 */
async function createLifecycleEvent(
  client: typeof prisma | Prisma.TransactionClient,
  intakeRequestId: string,
  eventType: IntakeLifecycleEventType,
  performedById: string | null,
  metadata?: Record<string, unknown>
) {
  await (client as typeof prisma).intakeLifecycleEvent.create({
    data: {
      intakeRequestId,
      eventType,
      performedById,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}

/**
 * Create a new intake request
 * Initial state: SUBMITTED
 * Automatically creates audit log entry
 */
export async function createIntake(data: {
  clientId: string;
  caseType: string;
  description: string;
  preferredArea?: string;
  priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
}) {
  const reviewDeadline = calculateReviewDeadline(data.priority);

  const intake = await prisma.intakeRequest.create({
    data: {
      clientId: data.clientId,
      caseType: data.caseType,
      description: data.description,
      preferredArea: data.preferredArea,
      priority: data.priority,
      status: 'SUBMITTED',
      reviewDeadline,
      createdAt: new Date(),
      submissionSnapshot: JSON.stringify({
        caseType: data.caseType,
        description: data.description,
        preferredArea: data.preferredArea,
        priority: data.priority,
        submittedAt: new Date().toISOString(),
      }),
    },
    include: {
      client: true,
    },
  });

  // Lifecycle event
  await createLifecycleEvent(prisma, intake.id, 'INTAKE_SUBMITTED', data.clientId);

  // Log audit entry
  await prisma.auditLog.create({
    data: {
      action: 'INTAKE_SUBMITTED',
      entityType: 'IntakeRequest',
      entityId: intake.id,
      performedById: data.clientId,
      details: JSON.stringify({
        priority: data.priority,
        caseType: data.caseType,
      }),
      timestamp: new Date(),
    },
  });

  return intake;
}

/**
 * Get all intakes pending admin review
 * Status: SUBMITTED
 * Ordered by review deadline (urgent first)
 */
export async function getAdminPendingIntakes() {
  const intakes = await prisma.intakeRequest.findMany({
    where: {
      status: 'SUBMITTED',
    },
    include: {
      client: {
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
        },
      },
      assignedToManager: {
        select: {
          id: true,
          email: true,
          fullName: true,
        },
      },
    },
    orderBy: [{ reviewDeadline: 'asc' }],
  });

  return intakes;
}

/**
 * Admin assigns intake to a manager
 * Updates status to ASSIGNED
 * Sets assignedToManagerId
 * Creates audit log
 */
export async function adminAssignIntakeToManager(
  intakeId: string,
  managerId: string,
  performedByAdminId: string
) {
  // Verify intake exists
  const intake = await prisma.intakeRequest.findUnique({
    where: { id: intakeId },
    include: { client: true },
  });

  if (!intake) {
    console.error(`[adminAssignIntakeToManager] Intake not found: ${intakeId}`);
    throw new Error('Intake not found');
  }

  console.log(`[adminAssignIntakeToManager] Found intake: ${intakeId}, status: ${intake.status}`);

  // Verify manager exists and has MANAGER role
  const manager = await prisma.user.findUnique({
    where: { id: managerId },
  });

  if (!manager) {
    console.error(`[adminAssignIntakeToManager] Manager not found: ${managerId}`);
    throw new Error('Manager not found');
  }

  if (manager.role !== 'MANAGER') {
    console.error(`[adminAssignIntakeToManager] User is not a manager: ${managerId}, role: ${manager.role}`);
    throw new Error('User is not a manager');
  }

  console.log(`[adminAssignIntakeToManager] Manager found: ${manager.email}`);

  // Only allow assignment if status is SUBMITTED (new intakes)
  // If already assigned, throw error
  if (intake.status !== 'SUBMITTED') {
    console.warn(`[adminAssignIntakeToManager] Intake in ${intake.status} state, cannot reassign. ID: ${intakeId}`);
    throw new Error(`Cannot assign intake in ${intake.status} state. Only SUBMITTED intakes can be assigned by admin.`);
  }

  // Update intake to ASSIGNED status
  console.log(`[adminAssignIntakeToManager] Assigning intake ${intakeId} to manager ${manager.email}`);
  const updated = await prisma.intakeRequest.update({
    where: { id: intakeId },
    data: {
      status: 'ASSIGNED',
      assignedToManagerId: managerId,
    },
    include: {
      client: true,
      assignedToManager: true,
    },
  });

  // Lifecycle event
  await createLifecycleEvent(prisma, intakeId, 'ASSIGNED_TO_MANAGER', performedByAdminId, {
    managerId,
    managerEmail: manager.email,
  });

  // Create audit log
  await prisma.auditLog.create({
    data: {
      action: 'INTAKE_ASSIGNED',
      entityType: 'IntakeRequest',
      entityId: intakeId,
      performedById: performedByAdminId,
      details: JSON.stringify({
        assignedTo: managerId,
        managerEmail: manager.email,
        clientName: intake.client?.fullName,
      }),
      timestamp: new Date(),
    },
  });

  // Notify the manager that an intake needs their review (plan F4).
  await emitNotification({
    userId: managerId,
    type: 'APPROVAL_NEEDED',
    title: `New intake from ${intake.client?.fullName || 'a client'} assigned to you`,
    description: 'Review the intake and assign your team.',
    priority: 'HIGH',
    actionUrl: '/manager/intakes',
  });

  bgSync.intake(intakeId); // manager intake-review SLA calendar event
  console.log(`[adminAssignIntakeToManager] Successfully assigned intake ${intakeId}`);
  return updated;
}

/**
 * Manager gets their pending intakes (assigned but not reviewed)
 * Status: ASSIGNED
 * Ordered by deadline
 */
export async function getManagerPendingIntakes(managerId: string) {
  return getManagerIntakes(managerId, 'needs_review');
}

export async function getManagerIntakes(
  managerId: string,
  tab: ManagerIntakeTab = 'needs_review'
) {
  let where: Prisma.IntakeRequestWhereInput;

  switch (tab) {
    case 'active':
      where = {
        assignedToManagerId: managerId,
        status: {
          in: ['ACCEPTED', 'IN_PROGRESS'],
        },
      };
      break;
    case 'completed':
      where = {
        assignedToManagerId: managerId,
        status: 'COMPLETED',
      };
      break;
    case 'deferred':
      where = {
        previousManagerId: managerId,
        deferralReason: {
          not: null,
        },
        assignedToManagerId: {
          not: managerId,
        },
      };
      break;
    case 'rejected':
      where = {
        status: 'REJECTED',
        lifecycleEvents: {
          some: {
            eventType: 'MANAGER_REJECTED',
            performedById: managerId,
          },
        },
      };
      break;
    case 'escalated':
      where = {
        status: 'ESCALATED_TO_ADMIN',
        previousManagerId: managerId,
      };
      break;
    case 'history':
      where = buildHistoricalManagerWhere(managerId);
      break;
    case 'needs_review':
    default:
      where = {
        assignedToManagerId: managerId,
        status: 'ASSIGNED',
      };
      break;
  }

  return prisma.intakeRequest.findMany({
    where,
    include: managerIntakeInclude,
    orderBy: [
      { reviewDeadline: 'asc' },
      { createdAt: 'desc' },
    ],
  });
}

export async function getManagerIntakeStats(
  managerId: string,
  period: ManagerStatsPeriod = 'all'
) {
  const createdAt = buildCreatedAtFilter(period);
  const historyWhere = buildHistoricalManagerWhere(managerId, createdAt);
  const needsReviewWhere: Prisma.IntakeRequestWhereInput = {
    assignedToManagerId: managerId,
    status: 'ASSIGNED',
  };

  if (createdAt) {
    needsReviewWhere.createdAt = createdAt;
  }

  const [needsReviewCount, convertedToCasesCount, completedCount, rejectedByMeCount] =
    await prisma.$transaction([
      prisma.intakeRequest.count({
        where: needsReviewWhere,
      }),
      prisma.intakeRequest.count({
        where: {
          ...historyWhere,
          createdCaseId: {
            not: null,
          },
        },
      }),
      prisma.intakeRequest.count({
        where: {
          ...historyWhere,
          status: 'COMPLETED',
        },
      }),
      prisma.intakeRequest.count({
        where: {
          ...(createdAt ? { createdAt } : {}),
          lifecycleEvents: {
            some: {
              eventType: 'MANAGER_REJECTED',
              performedById: managerId,
            },
          },
        },
      }),
    ]);

  return {
    needsReviewCount,
    convertedToCasesCount,
    completedCount,
    rejectedByMeCount,
  };
}

/**
 * Manager accepts intake and creates case WITH employee assignments
 *  CRITICAL FLOW - Employee assignment happens BEFORE case creation
 * - Validates manager ownership of employees
 * - Creates Case + CaseAssignments in transaction
 * - Max 3 employees per case
 * - Creates audit log
 */
export async function acceptIntakeWithEmployees(
  intakeId: string,
  managerId: string,
  employeeIds: string[],
  teamId?: string
) {
  try {
    console.log('[acceptIntakeWithEmployees] Starting with:', {
      intakeId,
      managerId,
      employeeCount: employeeIds.length,
      teamId,
    });

    // ====================================================================
    // 1. Validate Employee Count (max 3)
    // ====================================================================
    if (!employeeIds || employeeIds.length === 0) {
      throw new Error('At least one employee must be assigned');
    }

    if (employeeIds.length > 3) {
      throw new Error('Maximum 3 employees can be assigned to a case');
    }

    // ====================================================================
    // 2. Verify Intake & Manager Assignment
    // ====================================================================
    const intake = await prisma.intakeRequest.findUnique({
      where: { id: intakeId },
    });

    if (!intake) {
      throw new Error('Intake not found');
    }

    if (intake.status !== 'ASSIGNED') {
      throw new Error(`Cannot accept intake in ${intake.status} state`);
    }

    if (intake.assignedToManagerId !== managerId) {
      throw new Error('Intake is not assigned to this manager');
    }

    // ====================================================================
    // 3. Validate Manager Owns All Employees
    // ====================================================================
    const employees = await prisma.employee.findMany({
      where: {
        id: { in: employeeIds },
        managerId,
      },
    });

    if (employees.length !== employeeIds.length) {
      throw new Error(
        `Security: You can only assign your own employees. ${employees.length}/${employeeIds.length} belong to you.`
      );
    }

    // ====================================================================
    // 3.1 Resolve Team (manager-owned team or default team)
    // ====================================================================
    let resolvedTeam = await getOrCreateDefaultTeam(managerId);

    if (teamId) {
      await validateManagerOwnsTeam(managerId, teamId);
      resolvedTeam = await prisma.team.findUniqueOrThrow({
        where: { id: teamId },
      });
    }

    const invalidTeamEmployees = employees.filter(
      (employee) => employee.teamId && employee.teamId !== resolvedTeam.id
    );

    if (invalidTeamEmployees.length > 0) {
      throw new Error(
        `Selected employees must belong to the same team. Invalid count: ${invalidTeamEmployees.length}.`
      );
    }

    // ====================================================================
    // 4. Generate Case Number
    // ====================================================================
    const caseNumber = await generateCaseNumber();

    console.log('[acceptIntakeWithEmployees] Verified employees - creating case:', {
      caseNumber,
      assignedEmployees: employeeIds.length,
    });

    // ====================================================================
    // 5. Create Case + CaseAssignments in Transaction
    // ====================================================================
    const result = await prisma.$transaction(async (tx) => {
      // Create case
      const newCase = await tx.case.create({
        data: {
          caseNumber,
          clientId: intake.clientId,
          type: mapIntakeCaseTypeToCase(intake.caseType),
          title: intake.description?.substring(0, 500) || `Case for ${intake.id}`,
          description: intake.description,
          court: 'To be assigned',
          // Case is ACTIVE the moment a manager accepts and assigns employees —
          // the firm is now working it. Court assignment happens later via the
          // normal case update (court stays a placeholder until then). Per plan §4/F5.
          status: 'ACTIVE',
          priority:
            intake.priority === 'URGENT' || intake.priority === 'HIGH'
              ? 'HIGH'
              : intake.priority === 'MEDIUM'
                ? 'MEDIUM'
                : 'LOW',
          createdByManagerId: managerId,
          teamId: resolvedTeam.id,
          // Use first assigned employee as primary (legacy field)
          assignedEmployeeId: employeeIds[0],
          supervisorManagerId: managerId,
          createdAt: new Date(),
          totalTasks: 0,
          completedTasks: 0,
          progressPercentage: 0,
        },
      });

      // Documents are immutable historical records.
      //
      // A document may simultaneously belong to:
      //   - the original IntakeRequest (intakeRequestId) — NEVER cleared
      //   - the resulting Case          (caseId)          — set here
      //
      // We only POPULATE caseId; intakeRequestId is intentionally left untouched
      // so the original intake remains a permanent, faithful audit record of what
      // the client submitted. This is a re-link of the SAME logical row, not a
      // copy. Done inside the transaction so continuity is atomic with case
      // creation and can never be skipped by a missing follow-up frontend call.
      await tx.document.updateMany({
        where: { intakeRequestId: intakeId, deletedAt: null },
        data: { caseId: newCase.id }, // caseId only — intakeRequestId preserved
      });

      // Create CaseAssignments for each employee
      await tx.employee.updateMany({
        where: {
          id: { in: employeeIds },
          teamId: null,
        },
        data: {
          teamId: resolvedTeam.id,
        },
      });

      const assignments = await tx.caseAssignment.createMany({
        data: employeeIds.map((empId, index) => ({
          caseId: newCase.id,
          employeeId: empId,
          role: index === 0 ? 'PRIMARY_COUNSEL' : 'ASSOCIATE', // First is primary
          assignedAt: new Date(),
          assignedByManagerId: managerId,
        })),
      });

      // Update intake
      const updatedIntake = await tx.intakeRequest.update({
        where: { id: intakeId },
        data: {
          status: 'ACCEPTED',
          acceptedAt: new Date(),
          createdCaseId: newCase.id,
        },
        include: {
          client: true,
          assignedToManager: true,
        },
      });

      return { newCase, assignments, updatedIntake };
    }, { timeout: 15000 });

    console.log('[acceptIntakeWithEmployees] Transaction successful:', {
      caseId: result.newCase.id,
      assignmentCount: result.assignments.count,
    });

    // ====================================================================
    // 6. Create Audit Log + Lifecycle Events
    // ====================================================================
    await prisma.auditLog.create({
      data: {
        action: 'INTAKE_ACCEPTED_WITH_ASSIGNMENTS',
        entityType: 'IntakeRequest',
        entityId: intakeId,
        performedById: managerId,
        details: JSON.stringify({
          createdCase: result.newCase.id,
          caseNumber: result.newCase.caseNumber,
          teamId: resolvedTeam.id,
          assignedEmployees: employeeIds,
          assignmentCount: result.assignments.count,
        }),
        timestamp: new Date(),
      },
    });

    await createLifecycleEvent(prisma, intakeId, 'MANAGER_ACCEPTED', managerId);
    await createLifecycleEvent(prisma, intakeId, 'EMPLOYEE_ASSIGNED', managerId, {
      employeeIds,
      assignmentCount: result.assignments.count,
    });
    await createLifecycleEvent(prisma, intakeId, 'CASE_CREATED', managerId, {
      caseId: result.newCase.id,
      caseNumber: result.newCase.caseNumber,
    });

    // Notify each assigned employee that they are now on a new case, with a deep
    // link to their workspace case view (plan F4). Employee ids are user ids.
    // Done outside the transaction so a notification failure never rolls back
    // case creation. Exclude the acting manager from self-notification.
    const employeeRecipients = employeeIds.filter((eid) => eid && eid !== managerId);
    if (employeeRecipients.length > 0) {
      const assigningManager = result.updatedIntake.assignedToManager?.fullName;
      await emitNotification({
        userId: employeeRecipients,
        type: 'APPROVAL_NEEDED', // action required: the employee should engage the case
        title: `Case #${result.newCase.caseNumber} assigned to you`,
        description: assigningManager
          ? `${assigningManager} assigned you to this case.`
          : 'You have been assigned to this case.',
        priority: 'HIGH',
        relatedEntityType: 'CASE',
        relatedEntityId: result.newCase.id,
        actionUrl: `/workspace/cases/${result.newCase.id}`,
      });
    }

    bgSync.intake(intakeId);          // resolved → removes the intake-SLA event
    bgSync.case(result.newCase.id);   // new case → hearing/deadline events
    return result;
  } catch (error: any) {
    console.error('[acceptIntakeWithEmployees] Error:', {
      message: error.message,
      intakeId,
      managerId,
    });
    throw error;
  }
}

/**
 * Manager rejects intake with mandatory reason
 * Updates intake status to REJECTED
 * Reason is mandatory (minimum 10 characters)
 * Creates audit log
 */
export async function rejectIntakeWithReason(
  intakeId: string,
  managerId: string,
  rejectionReason: string
) {
  // Validate reason length
  if (!rejectionReason || rejectionReason.trim().length < 10) {
    throw new Error('Rejection reason must be at least 10 characters');
  }

  // Verify intake exists and manager is assigned
  const intake = await prisma.intakeRequest.findUnique({
    where: { id: intakeId },
  });

  if (!intake) {
    throw new Error('Intake not found');
  }

  if (intake.status !== 'ASSIGNED') {
    throw new Error(`Cannot reject intake in ${intake.status} state`);
  }

  if (intake.assignedToManagerId !== managerId) {
    throw new Error('Intake is not assigned to this manager');
  }

  // Update intake
  const updated = await prisma.intakeRequest.update({
    where: { id: intakeId },
    data: {
      status: 'REJECTED',
      rejectionReason,
      assignedToManagerId: null, // Remove from manager queue
    },
    include: {
      client: true,
    },
  });

  // Log audit entry
  await prisma.auditLog.create({
    data: {
      action: 'INTAKE_REJECTED',
      entityType: 'IntakeRequest',
      entityId: intakeId,
      performedById: managerId,
      details: JSON.stringify({
        reason: rejectionReason,
        reasonLength: rejectionReason.length,
      }),
      timestamp: new Date(),
    },
  });

  await createLifecycleEvent(prisma, intakeId, 'MANAGER_REJECTED', managerId, {
    rejectionReason,
  });

  bgSync.intake(intakeId); // resync intake-SLA calendar event
  return updated;
}

/**
 * Manager defers intake (reassigns to different manager)
 * Keeps status ASSIGNED so the receiving manager can action immediately
 * Keeps SAME IntakeRequest (not creating new)
 * Records who deferred FROM in previousManagerId
 * Reassigns to new manager
 * Deferral reason is mandatory (minimum 10 characters)
 * Creates audit log
 */
export async function deferIntakeToManager(
  intakeId: string,
  currentManagerId: string,
  newManagerId: string,
  deferralReason: string
) {
  const normalizedDeferralReason = deferralReason?.trim();

  if (!normalizedDeferralReason || normalizedDeferralReason.length < 10) {
    throw new Error('Deferral reason must be at least 10 characters');
  }

  // Verify intake exists and current manager is assigned
  const intake = await prisma.intakeRequest.findUnique({
    where: { id: intakeId },
  });

  if (!intake) {
    throw new Error('Intake not found');
  }

  if (intake.status !== 'ASSIGNED') {
    throw new Error(`Cannot defer intake in ${intake.status} state`);
  }

  if (intake.assignedToManagerId !== currentManagerId) {
    throw new Error('Intake is not assigned to this manager');
  }

  // Verify new manager exists
  const newManager = await prisma.user.findUnique({
    where: { id: newManagerId },
  });

  if (!newManager) {
    throw new Error('New manager not found');
  }

  if (newManager.role !== 'MANAGER') {
    throw new Error('New user is not a manager');
  }

  // Verify current manager doesn't defer to self
  if (currentManagerId === newManagerId) {
    throw new Error('Cannot defer intake to the same manager');
  }

  // Keep intake actionable for the new manager by keeping status in ASSIGNED.
  const updated = await prisma.intakeRequest.update({
    where: { id: intakeId },
    data: {
      status: 'ASSIGNED',
      previousManagerId: currentManagerId, // Track who deferred FROM
      assignedToManagerId: newManagerId, // Reassign to new manager
      deferralReason: normalizedDeferralReason,
    },
    include: {
      client: true,
      assignedToManager: true,
      previousManager: true,
    },
  });

  // Log audit entry
  await prisma.auditLog.create({
    data: {
      action: 'INTAKE_DEFERRED',
      entityType: 'IntakeRequest',
      entityId: intakeId,
      performedById: currentManagerId,
      details: JSON.stringify({
        deferredFrom: currentManagerId,
        deferredTo: newManagerId,
        reason: normalizedDeferralReason,
      }),
      timestamp: new Date(),
    },
  });

  const activeAdmins = await prisma.user.findMany({
    where: {
      role: 'ADMIN',
      isActive: true,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  if (activeAdmins.length > 0) {
    const fromManagerName = updated.previousManager?.fullName || 'A manager';
    const toManagerName = updated.assignedToManager?.fullName || 'another manager';
    const clientName = updated.client?.fullName || 'a client';

    await prisma.notification.createMany({
      data: activeAdmins.map((admin) => ({
        userId: admin.id,
        type: 'SYSTEM_ALERT',
        title: 'Intake deferred between managers',
        description: `${fromManagerName} deferred an intake for ${clientName} to ${toManagerName}. Reason: ${normalizedDeferralReason}`,
        relatedEntityType: 'SYSTEM',
        relatedEntityId: updated.id,
        actionUrl: '/dashboard/intakes',
        priority: 'HIGH',
      })),
    });
  }

  await createLifecycleEvent(prisma, intakeId, 'ASSIGNED_TO_MANAGER', currentManagerId, {
    managerId: newManagerId,
    managerEmail: newManager.email,
    deferredFromManagerId: currentManagerId,
    deferralReason: normalizedDeferralReason,
  });

  bgSync.intake(intakeId); // resync intake-SLA calendar event
  return updated;
}

/**
 * Auto-escalate intakes to admin when deadline passed
 * Called by cron job every 15 minutes
 * For intakes in ASSIGNED status past reviewDeadline
 * Updates status to ESCALATED_TO_ADMIN
 * Removes from manager queue (sets assignedToManagerId to null)
 * Records escalation timestamp
 */
export async function escalateOverdueIntakesToAdmin() {
  const now = new Date();
  const overdueIntakes = await prisma.intakeRequest.findMany({
    where: {
      status: 'ASSIGNED',
      reviewDeadline: {
        lt: now, // Deadline is in the past
      },
    },
    select: {
      id: true,
      assignedToManagerId: true,
      reviewDeadline: true,
    },
  });

  for (const intake of overdueIntakes) {
    await prisma.$transaction(async (tx) => {
      await tx.intakeRequest.update({
        where: {
          id: intake.id,
        },
        data: {
          status: 'ESCALATED_TO_ADMIN',
          previousManagerId: intake.assignedToManagerId,
          assignedToManagerId: null,
          escalatedToAdminAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'INTAKE_ESCALATED',
          entityType: 'IntakeRequest',
          entityId: intake.id,
          performedById: intake.assignedToManagerId || 'SYSTEM',
          details: JSON.stringify({
            reason: 'Auto-escalated: Review deadline exceeded',
            deadline: intake.reviewDeadline,
          }),
          timestamp: now,
        },
      });
    });
  }

  return { count: overdueIntakes.length };
}

/**
 * Get all intakes (admin view)
 * No status filter - admin sees everything
 * Can filter by status, priority, manager assignment
 */
export async function getAllIntakes(filters?: {
  status?: string;
  priority?: string;
  managerId?: string;
}) {
  const where: Prisma.IntakeRequestWhereInput = {};

  if (filters?.status) {
    where.status = filters.status as any;
  }

  if (filters?.priority) {
    where.priority = filters.priority as any;
  }

  if (filters?.managerId) {
    where.assignedToManagerId = filters.managerId;
  }

  const intakes = await prisma.intakeRequest.findMany({
    where,
    include: {
      client: {
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
        },
      },
      assignedToManager: {
        select: {
          id: true,
          email: true,
          fullName: true,
        },
      },
      previousManager: {
        select: {
          id: true,
          email: true,
          fullName: true,
        },
      },
      reviewedByAdmin: {
        select: {
          id: true,
          email: true,
          fullName: true,
        },
      },
      createdCase: {
        select: {
          id: true,
          caseNumber: true,
          status: true,
          assignedEmployees: {
            select: {
              role: true,
              employee: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
        },
      },
      lifecycleEvents: {
        include: {
          performedBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
        orderBy: { occurredAt: 'asc' },
      },
    },
    orderBy: [
      { reviewDeadline: 'asc' },
      { createdAt: 'desc' },
    ],
  });

  return intakes;
}

/**
 * Get single intake by ID with full details
 */
export async function getIntakeById(intakeId: string) {
  const intake = await prisma.intakeRequest.findUnique({
    where: { id: intakeId },
    include: {
      client: true,
      assignedToManager: true,
      reviewedByAdmin: true,
      previousManager: true,
      createdCase: {
        include: {
          assignedEmployees: {
            select: {
              role: true,
              employee: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          tasks: true,
        },
      },
      auditLog: {
        include: {
          performedBy: {
            select: {
              id: true,
              email: true,
              fullName: true,
            },
          },
        },
        orderBy: {
          timestamp: 'desc',
        },
      },
      lifecycleEvents: {
        include: {
          performedBy: {
            select: { id: true, fullName: true },
          },
        },
        orderBy: { occurredAt: 'asc' },
      },
    },
  });

  return intake;
}

/**
 * Get intakes for a specific client
 */
export async function getClientIntakes(clientId: string) {
  const intakes = await prisma.intakeRequest.findMany({
    where: {
      clientId,
    },
    include: {
      assignedToManager: {
        select: {
          id: true,
          email: true,
          fullName: true,
        },
      },
      createdCase: {
        select: {
          id: true,
          caseNumber: true,
          status: true,
          assignedEmployees: {
            select: {
              role: true,
              employee: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
        },
      },
      lifecycleEvents: {
        select: {
          id: true,
          eventType: true,
          occurredAt: true,
        },
        orderBy: { occurredAt: 'asc' as const },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  return intakes;
}

/**
 * Sync intake status when the linked case status changes.
 * Called from the case update route when a case status changes.
 * Maps: Case ACTIVE → Intake IN_PROGRESS, Case CLOSED → Intake COMPLETED
 */
export async function syncIntakeStatusFromCase(
  caseId: string,
  newCaseStatus: string,
  performedById: string
) {
  const intake = await prisma.intakeRequest.findFirst({
    where: { createdCaseId: caseId },
  });

  if (!intake) return; // Case was not created from an intake

  // Only sync if intake is in a state that makes sense
  if (newCaseStatus === 'ACTIVE' && (intake.status === 'ACCEPTED' || intake.status === 'IN_PROGRESS')) {
    if (intake.status !== 'IN_PROGRESS') {
      await prisma.intakeRequest.update({
        where: { id: intake.id },
        data: { status: 'IN_PROGRESS' },
      });
      await createLifecycleEvent(prisma, intake.id, 'CASE_IN_PROGRESS', performedById, { caseId });
    }
  } else if (newCaseStatus === 'CLOSED' && (intake.status === 'ACCEPTED' || intake.status === 'IN_PROGRESS')) {
    await prisma.intakeRequest.update({
      where: { id: intake.id },
      data: { status: 'COMPLETED' },
    });
    await createLifecycleEvent(prisma, intake.id, 'CASE_COMPLETED', performedById, { caseId });
  }
}

export default {
  generateCaseNumber,
  calculateReviewDeadline,
  createIntake,
  getAdminPendingIntakes,
  adminAssignIntakeToManager,
  getManagerIntakes,
  getManagerIntakeStats,
  getManagerPendingIntakes,
  rejectIntakeWithReason,
  deferIntakeToManager,
  escalateOverdueIntakesToAdmin,
  getAllIntakes,
  getIntakeById,
  getClientIntakes,
  syncIntakeStatusFromCase,
};
