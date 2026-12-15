import { Request, Response } from 'express';
import * as intakeService from '../services/intakeService';

function managerHasHistoricalAccess(
  intake: Awaited<ReturnType<typeof intakeService.getIntakeById>>,
  managerId: string
) {
  if (!intake) {
    return false;
  }

  if (intake.assignedToManagerId === managerId || intake.previousManagerId === managerId) {
    return true;
  }

  return (intake.lifecycleEvents || []).some((event) => {
    if (event.eventType === 'MANAGER_REJECTED' && event.performedBy?.id === managerId) {
      return true;
    }

    if (event.eventType !== 'ASSIGNED_TO_MANAGER' || typeof event.metadata !== 'string') {
      return false;
    }

    try {
      const metadata = JSON.parse(event.metadata) as {
        managerId?: string;
        deferredFromManagerId?: string;
      };
      return (
        metadata.managerId === managerId ||
        metadata.deferredFromManagerId === managerId
      );
    } catch {
      return (
        event.metadata.includes(`"managerId":"${managerId}"`) ||
        event.metadata.includes(`"deferredFromManagerId":"${managerId}"`)
      );
    }
  });
}

// ============================================================================
// POST /api/intakes - Client submits new intake request
// ============================================================================
export async function createIntake(req: Request, res: Response) {
  try {
    const { caseType, description, preferredArea, priority } = req.body;
    const clientId = req.user?.userId;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!caseType || !description) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: caseType, description',
      });
    }

    if (!priority) {
      return res.status(400).json({
        success: false,
        message: 'Missing required field: priority (URGENT, HIGH, MEDIUM, LOW)',
      });
    }

    // ====================================================================
    // 2. Validate Priority Enum
    // ====================================================================
    const validPriorities = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];
    if (!validPriorities.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid priority. Must be: URGENT, HIGH, MEDIUM, or LOW',
      });
    }

    // ====================================================================
    // 3. Validate Description Length
    // ====================================================================
    if (description.trim().length < 20) {
      return res.status(400).json({
        success: false,
        message: 'Description must be at least 20 characters',
      });
    }

    if (!clientId || typeof clientId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - client ID not found in token',
      });
    }

    // ====================================================================
    // 4. Create Intake
    // ====================================================================
    const intake = await intakeService.createIntake({
      clientId,
      caseType,
      description,
      preferredArea,
      priority,
    });

    return res.status(201).json({
      success: true,
      message: 'Intake request submitted successfully',
      data: intake,
    });
  } catch (error: any) {
    console.error('Error creating intake:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to create intake request',
    });
  }
}

// ============================================================================
// GET /api/intakes/admin/pending - Admin views pending intakes (SUBMITTED)
// ============================================================================
// Role: ADMIN
export async function getAdminPendingIntakes(req: Request, res: Response) {
  try {
    const intakes = await intakeService.getAdminPendingIntakes();

    return res.status(200).json({
      success: true,
      message: 'Pending intakes retrieved successfully',
      data: intakes,
      count: intakes.length,
    });
  } catch (error: any) {
    console.error('Error fetching admin pending intakes:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch intakes',
    });
  }
}

// ============================================================================
// POST /api/intakes/:id/admin/assign - Admin assigns intake to manager
// ============================================================================
// Role: ADMIN
export async function adminAssignIntakeToManager(
  req: Request,
  res: Response
) {
  try {
    const { id } = req.params;
    const { managerId } = req.body;
    const adminId = req.user?.userId;

    console.log('[adminAssignIntakeToManager] Request received:', {
      intakeId: id,
      managerId: managerId,
      adminId: adminId,
      body: req.body,
    });

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing intake ID',
      });
    }

    if (!adminId || typeof adminId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - admin ID not found in token',
      });
    }

    if (!managerId) {
      console.error('[adminAssignIntakeToManager] Missing managerId in request body');
      console.error('[adminAssignIntakeToManager] Request body:', req.body);
      return res.status(400).json({
        success: false,
        message: 'Missing required field: managerId',
        details: process.env.NODE_ENV === 'development' ? { receivedBody: req.body } : undefined,
      });
    }

    if (typeof managerId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'managerId must be a string',
      });
    }

    // ====================================================================
    // 2. Assign Intake
    // ====================================================================
    const updated = await intakeService.adminAssignIntakeToManager(
      id,
      managerId,
      adminId
    );

    return res.status(200).json({
      success: true,
      message: 'Intake assigned to manager successfully',
      data: updated,
    });
  } catch (error: any) {
    console.error('[adminAssignIntakeToManager] Error:', {
      message: error.message,
      stack: error.stack,
      intakeId: req.params.id,
      body: req.body,
    });
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to assign intake',
      details: process.env.NODE_ENV === 'development' ? { error: error.message } : undefined,
    });
  }
}

// ============================================================================
// GET /api/intakes/manager/pending - Manager views their pending intakes
// ============================================================================
// Role: MANAGER
export async function getManagerPendingIntakes(req: Request, res: Response) {
  try {
    const managerId = req.user?.userId;

    if (!managerId || typeof managerId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - manager ID not found in token',
      });
    }

    const intakes = await intakeService.getManagerPendingIntakes(managerId);

    return res.status(200).json({
      success: true,
      message: 'Your pending intakes retrieved successfully',
      data: intakes,
      count: intakes.length,
    });
  } catch (error: any) {
    console.error('Error fetching manager pending intakes:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch intakes',
    });
  }
}

// ============================================================================
// GET /api/intakes/manager/stats - Manager dashboard metrics
// ============================================================================
// Role: MANAGER
export async function getManagerIntakeStats(req: Request, res: Response) {
  try {
    const managerId = req.user?.userId;
    const period = req.query.period;

    if (!managerId || typeof managerId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - manager ID not found in token',
      });
    }

    const normalizedPeriod =
      period === '30d' || period === '90d' || period === 'all' ? period : 'all';

    const stats = await intakeService.getManagerIntakeStats(
      managerId,
      normalizedPeriod
    );

    return res.status(200).json({
      success: true,
      message: 'Manager intake stats retrieved successfully',
      data: stats,
    });
  } catch (error: any) {
    console.error('Error fetching manager intake stats:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch manager stats',
    });
  }
}

// ============================================================================
// POST /api/intakes/:id/manager/accept - Manager accepts intake (creates case)
// ============================================================================
// Role: MANAGER
export async function acceptIntakeAndCreateCase(
  req: Request,
  res: Response
) {
  try {
    const { id } = req.params;
    const { employeeIds, teamId } = req.body || {};
    const managerId = req.user?.userId;

    // ====================================================================
    // Validate required parameters
    // ====================================================================
    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing intake ID',
      });
    }

    if (!managerId || typeof managerId !== 'string') {
      console.error('[acceptIntakeAndCreateCase] Missing or invalid managerId:', {
        managerId,
        user: req.user,
      });
      return res.status(401).json({
        success: false,
        message: 'Authentication required - manager ID not found in token',
      });
    }

    // ====================================================================
    // Employees are mandatory. This legacy endpoint previously auto-created
    // the manager as a placeholder Employee and a case with no real assignees,
    // which hid the intake. It now delegates to the single validated accept
    // path (acceptIntakeWithEmployees) — the one source of truth for case
    // creation from intake. See plan F1 / §0.1.
    // ====================================================================
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one employee must be assigned to accept an intake.',
      });
    }

    console.log('[acceptIntakeAndCreateCase] Processing acceptance:', {
      intakeId: id,
      managerId,
      employeeCount: employeeIds.length,
    });

    const result = await intakeService.acceptIntakeWithEmployees(
      id,
      managerId,
      employeeIds,
      teamId
    );

    console.log('[acceptIntakeAndCreateCase] Success - case created:', {
      caseId: result.newCase.id,
      caseNumber: result.newCase.caseNumber,
    });

    return res.status(201).json({
      success: true,
      message: 'Intake accepted and case created successfully',
      data: {
        intake: result.updatedIntake,
        case: result.newCase,
      },
    });
  } catch (error: any) {
    console.error('[acceptIntakeAndCreateCase] Error:', {
      message: error.message,
      code: error.code,
      meta: error.meta,
      stack: error.stack,
    });

    // Foreign key constraint errors
    if (error.code === 'P2003') {
      const constraint = error.meta?.constraint || 'Unknown';
      return res.status(400).json({
        success: false,
        message: `Foreign key constraint violated: ${constraint}. Manager may not have required Employee/Manager profiles.`,
        error: process.env.NODE_ENV === 'development' ? {
          code: error.code,
          constraint: constraint,
          message: error.message,
        } : undefined,
      });
    }

    // Prisma validation errors
    if (error.code === 'P2002') {
      return res.status(400).json({
        success: false,
        message: 'Unique constraint violated: ' + error.meta?.target?.join(', '),
      });
    }

    // Prisma argument validation errors
    if (error.code === 'P2009' || error.message?.includes('Invalid')) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request data: ' + error.message,
      });
    }

    // Business logic errors
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to accept intake',
    });
  }
}

// ============================================================================
// POST /api/intakes/:id/manager/accept-with-employees - Manager accepts with employee assignments
// ============================================================================
// Role: MANAGER
// NEW CRITICAL FLOW: Manager selects employees BEFORE case creation
// Requires: employeeIds (array, 1-3 employees)
export async function acceptIntakeWithEmployees(
  req: Request,
  res: Response
) {
  try {
    const { id } = req.params;
    const { employeeIds, teamId } = req.body;
    const managerId = req.user?.userId;

    // ====================================================================
    // 1. Validate Required Parameters
    // ====================================================================
    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing intake ID',
      });
    }

    if (!managerId || typeof managerId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - manager ID not found in token',
      });
    }

    if (!Array.isArray(employeeIds)) {
      return res.status(400).json({
        success: false,
        message: 'employeeIds must be an array',
      });
    }

    if (teamId !== undefined && typeof teamId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'teamId must be a string when provided',
      });
    }

    // ====================================================================
    // 2. Accept with Employee Assignments
    // ====================================================================
    console.log('[acceptIntakeWithEmployees] Processing:', {
      intakeId: id,
      managerId,
      employeeCount: employeeIds.length,
      teamId,
    });

    const result = await intakeService.acceptIntakeWithEmployees(
      id,
      managerId,
      employeeIds,
      teamId
    );

    console.log('[acceptIntakeWithEmployees] Success:', {
      caseId: result.newCase.id,
      caseNumber: result.newCase.caseNumber,
    });

    return res.status(201).json({
      success: true,
      message: 'Intake accepted with employee assignments',
      data: {
        intake: result.updatedIntake,
        case: result.newCase,
        assignments: result.assignments,
      },
    });
  } catch (error: any) {
    console.error('[acceptIntakeWithEmployees] Error:', {
      message: error.message,
      retakeId: req.params.id,
    });

    // Validation errors
    if (error.message.includes('must be assigned')) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    if (error.message.includes('Security:')) {
      return res.status(403).json({
        success: false,
        message: error.message,
      });
    }

    if (error.message.includes('Intake not found')) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    // Generic error
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to accept intake with employees',
    });
  }
}

// ============================================================================
// POST /api/intakes/:id/manager/reject - Manager rejects intake
// ============================================================================
// Role: MANAGER
// Requires: rejectionReason (minimum 10 characters, mandatory)
export async function rejectIntakeWithReason(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { rejectionReason } = req.body;
    const managerId = req.user?.userId;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing intake ID',
      });
    }

    if (!managerId || typeof managerId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - manager ID not found',
      });
    }

    if (!rejectionReason) {
      return res.status(400).json({
        success: false,
        message: 'Missing required field: rejectionReason',
      });
    }

    if (rejectionReason.trim().length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason must be at least 10 characters',
      });
    }

    // ====================================================================
    // 2. Reject Intake
    // ====================================================================
    const updated = await intakeService.rejectIntakeWithReason(
      id,
      managerId,
      rejectionReason
    );

    return res.status(200).json({
      success: true,
      message: 'Intake rejected successfully',
      data: updated,
    });
  } catch (error: any) {
    console.error('Error rejecting intake:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to reject intake',
    });
  }
}

// ============================================================================
// POST /api/intakes/:id/manager/defer - Manager defers intake to another manager
// ============================================================================
// Role: MANAGER
// Requires: newManagerId, deferralReason (minimum 10 characters)
export async function deferIntakeToManager(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { newManagerId, deferralReason } = req.body;
    const currentManagerId = req.user?.userId;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing intake ID',
      });
    }

    if (!currentManagerId || typeof currentManagerId !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - manager ID not found',
      });
    }

    if (!newManagerId) {
      return res.status(400).json({
        success: false,
        message: 'Missing required field: newManagerId',
      });
    }

    if (typeof newManagerId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'newManagerId must be a string',
      });
    }

    const normalizedNewManagerId = newManagerId.trim();

    if (!normalizedNewManagerId) {
      return res.status(400).json({
        success: false,
        message: 'newManagerId cannot be empty',
      });
    }

    if (normalizedNewManagerId === currentManagerId) {
      return res.status(400).json({
        success: false,
        message: 'Cannot defer intake to the same manager',
      });
    }

    if (typeof deferralReason !== 'string' || deferralReason.trim().length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Deferral reason must be at least 10 characters',
      });
    }

    const normalizedDeferralReason = deferralReason.trim();

    // ====================================================================
    // 2. Defer Intake
    // ====================================================================
    const updated = await intakeService.deferIntakeToManager(
      id,
      currentManagerId,
      normalizedNewManagerId,
      normalizedDeferralReason
    );

    return res.status(200).json({
      success: true,
      message: 'Intake deferred to manager successfully',
      data: updated,
    });
  } catch (error: any) {
    console.error('Error deferring intake:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to defer intake',
    });
  }
}

// ============================================================================
// GET /api/intakes - Get all intakes with optional filters
// ============================================================================
// Role: ADMIN (see all) | MANAGER (see their queue) | CLIENT (see their own)
export async function getAllIntakes(req: Request, res: Response) {
  try {
    const userRole = req.user?.role;
    const userId = req.user?.userId;
    const { status, priority, managerId, tab } = req.query;

    // ====================================================================
    // 1. Filter by User Role
    // ====================================================================
    if (userRole === 'ADMIN') {
      // Admin sees everything with optional filters
      const intakes = await intakeService.getAllIntakes({
        status: status as string,
        priority: priority as string,
        managerId: managerId as string,
      });

      return res.status(200).json({
        success: true,
        message: 'All intakes retrieved successfully',
        data: intakes,
        count: intakes.length,
      });
    } else if (userRole === 'MANAGER') {
      // Manager sees only their queue
      if (!userId || typeof userId !== 'string') {
        return res.status(401).json({
          success: false,
          message: 'Authentication required - manager ID not found in token',
        });
      }

      const normalizedTab = typeof tab === 'string' && tab ? tab : 'needs_review';
      const intakes = await intakeService.getManagerIntakes(userId, normalizedTab);

      return res.status(200).json({
        success: true,
        message: 'Your intakes retrieved successfully',
        data: intakes,
        count: intakes.length,
      });
    } else if (userRole === 'CLIENT') {
      // Client sees only their own intakes
      if (!userId || typeof userId !== 'string') {
        return res.status(401).json({
          success: false,
          message: 'Authentication required - client ID not found in token',
        });
      }

      const intakes = await intakeService.getClientIntakes(userId);

      return res.status(200).json({
        success: true,
        message: 'Your intakes retrieved successfully',
        data: intakes,
        count: intakes.length,
      });
    } else {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions to view intakes',
      });
    }
  } catch (error: any) {
    console.error('Error fetching intakes:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch intakes',
    });
  }
}

// ============================================================================
// GET /api/intakes/:id - Get single intake by ID
// ============================================================================
// Role: CLIENT (own intakes) | MANAGER (assigned intakes) | ADMIN (all)
export async function getIntakeById(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const userRole = req.user?.role;
    const userId = req.user?.userId;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing intake ID',
      });
    }

    // ====================================================================
    // 1. Fetch Intake
    // ====================================================================
    const intake = await intakeService.getIntakeById(id);

    if (!intake) {
      return res.status(404).json({
        success: false,
        message: 'Intake not found',
      });
    }

    // ====================================================================
    // 2. Check Permissions
    // ====================================================================
    const isOwner = intake.clientId === userId;
    const isAssignedManager =
      userRole === 'MANAGER' && !!userId && managerHasHistoricalAccess(intake, userId);
    const isAdmin = userRole === 'ADMIN';

    if (!isOwner && !isAssignedManager && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view this intake',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Intake retrieved successfully',
      data: intake,
    });
  } catch (error: any) {
    console.error('Error fetching intake:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch intake',
    });
  }
}

export default {
  createIntake,
  getAdminPendingIntakes,
  adminAssignIntakeToManager,
  getManagerPendingIntakes,
  getManagerIntakeStats,
  acceptIntakeAndCreateCase,
  acceptIntakeWithEmployees,
  rejectIntakeWithReason,
  deferIntakeToManager,
  getAllIntakes,
  getIntakeById,
};
