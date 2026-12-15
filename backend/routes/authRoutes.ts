import { Router, Request, Response, NextFunction, RequestHandler } from 'express';
import {
  signup,
  login,
  adminLogin,
  verifyTokenEndpoint,
  createAdmin,
  logout,
  forgotPassword,
  verifyOTPEndpoint,
  resetPasswordEndpoint,
  getCurrentUserProfile,
  updateCurrentUserProfile,
} from './authController';
import { extractTokenFromHeader, verifyToken } from '../lib/auth';
import { updateRequestContext } from '../lib/requestContext';
import { prisma } from '../lib/prisma';

const router = Router();

// ============================================================================
// Middleware - Auth Verification
// ============================================================================

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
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
const authMiddleware: RequestHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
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

    const activeUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        deletedAt: true,
        lastLogout: true,
      },
    });

    if (!activeUser) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists',
      });
    }

    if (!activeUser.isActive || activeUser.deletedAt) {
      return res.status(403).json({
        success: false,
        message: 'Account is disabled or deleted',
      });
    }

    // Tokens issued before the user's last logout / password change are revoked.
    const issuedAtSeconds = Number((payload as { iat?: number }).iat || 0);
    if (
      activeUser.lastLogout &&
      issuedAtSeconds > 0 &&
      issuedAtSeconds < Math.floor(activeUser.lastLogout.getTime() / 1000)
    ) {
      return res.status(401).json({
        success: false,
        message: 'Session has ended. Please log in again.',
      });
    }

    req.user = {
      userId: activeUser.id,
      email: activeUser.email,
      role: activeUser.role,
    };

    updateRequestContext({
      userId: activeUser.id,
      userEmail: activeUser.email,
      userRole: activeUser.role,
    });

    next();
  } catch (error) {
    console.error('Error in authMiddleware:', error);
    return res.status(500).json({
      success: false,
      message: 'Authentication middleware failed',
    });
  }
};

/**
 * Middleware to check if user is admin
 * Must be used after authMiddleware
 */
const adminMiddleware: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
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
};

// ============================================================================
// Routes
// ============================================================================

// Public routes
router.post('/signup', signup);
router.post('/login', login);
router.post('/admin-login', adminLogin);
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOTPEndpoint);
router.post('/reset-password', resetPasswordEndpoint);

// Protected routes
router.post('/verify', authMiddleware, verifyTokenEndpoint);
router.post('/logout', authMiddleware, logout);
router.get('/me', authMiddleware, getCurrentUserProfile);
router.put('/me', authMiddleware, updateCurrentUserProfile);
router.post('/create-admin', authMiddleware, adminMiddleware, createAdmin);

export { router as authRoutes, authMiddleware, adminMiddleware };
