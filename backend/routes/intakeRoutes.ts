import { Router, Request, Response, NextFunction } from 'express';
import {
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
} from './intakeController';
import { extractTokenFromHeader, verifyToken } from '../lib/auth';

const router = Router();

// ============================================================================
// Middleware - Auth Verification (shared with authRoutes)
// ============================================================================

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
        role: string;
      };
    }
  }
}

/**
 * Middleware to verify JWT token
 * Extracts token from Authorization header and verifies it
 * Attaches user data to req.user if valid
 */
function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = extractTokenFromHeader(req.headers.authorization);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'No token provided',
    });
  }

  const payload = verifyToken(token);

  if (!payload) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token',
    });
  }

  req.user = payload;
  next();
}

/**
 * Middleware to check if user is client
 * Must be used after authMiddleware
 */
function clientMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }

  if (req.user.role !== 'CLIENT') {
    return res.status(403).json({
      success: false,
      message: 'Client access required',
    });
  }

  next();
}

/**
 * Middleware to check if user is manager
 * Must be used after authMiddleware
 */
function managerMiddleware(req: Request, res: Response, next: NextFunction) {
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
}

/**
 * Middleware to check if user is admin
 * Must be used after authMiddleware
 */
function adminMiddleware(req: Request, res: Response, next: NextFunction) {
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

  next();
}

// ============================================================================
// Routes - Admin Access (MUST come before :id routes!)
// ============================================================================

/**
 * GET /api/intakes/admin/pending
 * Get all pending intakes (SUBMITTED status only)
 * Role: ADMIN
 * Used by admin to review and assign to managers
 */
router.get('/admin/pending', authMiddleware, adminMiddleware, getAdminPendingIntakes);

/**
 * POST /api/intakes/:id/admin/assign
 * Admin assigns intake to a manager
 * Role: ADMIN
 * Body: { managerId: string }
 * Updates: status -> ASSIGNED, assignedToManagerId -> managerId
 */
router.post(
  '/:id/admin/assign',
  authMiddleware,
  adminMiddleware,
  adminAssignIntakeToManager
);

// ============================================================================
// Routes - Manager Access (MUST come before :id routes!)
// ============================================================================

/**
 * GET /api/intakes/manager/pending
 * Get manager's pending intakes (ASSIGNED status only)
 * Role: MANAGER
 */
router.get('/manager/pending', authMiddleware, managerMiddleware, getManagerPendingIntakes);

/**
 * GET /api/intakes/manager/stats
 * Get manager dashboard intake stats
 * Role: MANAGER
 */
router.get('/manager/stats', authMiddleware, managerMiddleware, getManagerIntakeStats);

/**
 * POST /api/intakes/:id/manager/accept
 * Manager accepts intake and creates case
 * Role: MANAGER (must be assigned manager)
 */
router.post(
  '/:id/manager/accept',
  authMiddleware,
  managerMiddleware,
  acceptIntakeAndCreateCase
);

/**
 * POST /api/intakes/:id/manager/accept-with-employees
 * Manager accepts intake WITH employee assignments (NEW CRITICAL FLOW)
 * Role: MANAGER (must be assigned manager)
 * Body: { employeeIds: string[] (1-3 employees), teamId?: string }
 */
router.post(
  '/:id/manager/accept-with-employees',
  authMiddleware,
  managerMiddleware,
  acceptIntakeWithEmployees
);

/**
 * POST /api/intakes/:id/manager/reject
 * Manager rejects intake with mandatory reason
 * Role: MANAGER (must be assigned manager)
 * Body: { rejectionReason: string (min 10 chars) }
 */
router.post(
  '/:id/manager/reject',
  authMiddleware,
  managerMiddleware,
  rejectIntakeWithReason
);

/**
 * POST /api/intakes/:id/manager/defer
 * Manager defers intake to another manager (reassigns same intake)
 * Role: MANAGER (must be assigned manager)
 * Body: { newManagerId: string, deferralReason?: string }
 */
router.post(
  '/:id/manager/defer',
  authMiddleware,
  managerMiddleware,
  deferIntakeToManager
);

// ============================================================================
// Routes - Public (but authenticated) - MUST COME AFTER ALL SPECIFIC ROUTES!
// ============================================================================

/**
 * POST /api/intakes
 * Create new intake request (CLIENT submits)
 * Role: CLIENT (public to authenticated clients)
 * Body: { caseType, description, preferredArea?, priority }
 */
router.post('/', authMiddleware, clientMiddleware, createIntake);

/**
 * GET /api/intakes
 * Get all intakes (role-based filtering)
 * Role: ADMIN (all intakes), MANAGER (own queue), CLIENT (own intakes)
 */
router.get('/', authMiddleware, getAllIntakes);

/**
 * GET /api/intakes/:id
 * Get single intake by ID (role-based access control)
 * Role: ADMIN (all), MANAGER (assigned), CLIENT (own)
 */
router.get('/:id', authMiddleware, getIntakeById);

export { router as intakeRoutes };
