import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

// ============================================================================
// Password Operations
// ============================================================================

/**
 * Hash a plain text password using bcrypt
 * @param password - Plain text password
 * @returns Hashed password
 */
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 10;
  return bcrypt.hash(password, saltRounds);
}

/**
 * Verify a plain text password against a hashed password
 * @param password - Plain text password to verify
 * @param hash - Hashed password from database
 * @returns True if password matches, false otherwise
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ============================================================================
// JWT Token Operations
// ============================================================================

interface TokenPayload {
  userId: string;
  email: string;
  role: string;
}

// P3 hardening: a JWT secret is mandatory. The insecure dev fallback lets anyone forge
// admin tokens, so refuse to run in production without a real JWT_SECRET (fail-fast at boot).
const DEFAULT_SECRET = 'your-secret-key-change-in-production';
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || DEFAULT_SECRET;
  if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || secret === DEFAULT_SECRET)) {
    throw new Error('FATAL: JWT_SECRET must be set to a strong value in production.');
  }
  return secret;
}

/**
 * Generate JWT token for authenticated user
 * @param payload - Token payload (userId, email, role)
 * @returns Signed JWT token
 */
export function generateToken(payload: TokenPayload): string {
  const secret = getJwtSecret();
  const expiresIn = '24h'; // Token expires in 24 hours

  return jwt.sign(payload, secret, { expiresIn, algorithm: 'HS256' });
}

/**
 * Verify and decode JWT token
 * @param token - JWT token to verify
 * @returns Decoded token payload or null if invalid
 */
export function verifyToken(token: string): TokenPayload | null {
  try {
    const secret = getJwtSecret();
    // Pin the algorithm so a forged token can't downgrade to `none` or an asymmetric alg.
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as TokenPayload;
    return decoded;
  } catch (error) {
    console.error('Token verification failed:', error);
    return null;
  }
}

/**
 * Extract token from Authorization header
 * @param authHeader - Authorization header string
 * @returns Token or null if not found
 */
export function extractTokenFromHeader(authHeader?: string): string | null {
  if (!authHeader) return null;

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null;
  }

  return parts[1];
}

// ============================================================================
// Validation Utilities
// ============================================================================

/**
 * Validate email format
 * @param email - Email to validate
 * @returns True if valid email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate password strength
 * @param password - Password to validate
 * @returns Object with isValid and message
 */
export function validatePasswordStrength(password: string): {
  isValid: boolean;
  message?: string;
} {
  if (password.length < 8) {
    return {
      isValid: false,
      message: 'Password must be at least 8 characters long',
    };
  }

  if (!/[A-Z]/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one uppercase letter',
    };
  }

  if (!/[a-z]/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one lowercase letter',
    };
  }

  if (!/[0-9]/.test(password)) {
    return {
      isValid: false,
      message: 'Password must contain at least one number',
    };
  }

  return { isValid: true };
}

/**
 * Validate user role
 * @param role - Role to validate
 * @returns True if role is valid
 */
export function isValidRole(role: string): boolean {
  const validRoles = ['ADMIN', 'MANAGER', 'EMPLOYEE', 'CLIENT'];
  return validRoles.includes(role);
}

/**
 * Check if user is admin
 * @param role - User role
 * @returns True if user is admin
 */
export function isAdmin(role: string): boolean {
  return role === 'ADMIN';
}

/**
 * Check if role can be created during signup
 * SECURITY: Only CLIENT can be created via public signup
 * Employee/Manager/Admin must be created by system admin only
 * @param role - Role to check
 * @returns True if only CLIENT (public signup allowed)
 */
export function canCreateRoleViaSignup(role: string): boolean {
  // ✅ Only CLIENT accounts allowed via public signup
  return role === 'CLIENT';
}
