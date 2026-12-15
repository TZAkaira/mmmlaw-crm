import { prisma } from '../lib/prisma';
import { hashPassword, canCreateRoleViaSignup } from '../lib/auth';
import { UserRole } from '@prisma/client';

// ============================================================================
// User Creation
// ============================================================================

interface CreateUserPayload {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: UserRole; // ADMIN, MANAGER, EMPLOYEE, CLIENT
}

/**
 * Create a new user during signup
 * - Only allows CLIENT role (others must be created by admin)
 * - Checks email uniqueness
 * - Hashes password
 * - Creates User record
 * - Creates CLIENT record
 * - Returns user data (NO password)
 */
export async function createUserFromSignup(payload: CreateUserPayload & { companyName?: string }) {
  const { email, password, fullName, phone, role, companyName } = payload;

  // ========================================================================
  // 1. Validate Role (Security) - Only CLIENT allowed via signup
  // ========================================================================
  if (role !== 'CLIENT') {
    throw {
      status: 403,
      message: `Cannot create account with role: ${role}. Only CLIENT accounts can be created via public signup. Employee/Manager/Admin accounts must be created by administrators.`,
    };
  }

  // ========================================================================
  // 2. Check Email Uniqueness
  // ========================================================================
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw {
      status: 409,
      message: `Email already registered: ${email}`,
    };
  }

  // ========================================================================
  // 3. Hash Password
  // ========================================================================
  const hashedPassword = await hashPassword(password);

  // ========================================================================
  // 4. Create User Record
  // ========================================================================
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      fullName,
      phone: phone || null,
      role: role as UserRole,
      isActive: true,
    },
  });

  // ========================================================================
  // 5. Create CLIENT Record
  // ========================================================================
  // ✅ Only CLIENT accounts created via public signup
  await prisma.client.create({
    data: {
      id: user.id,
      companyName: companyName || fullName,
      clientType: 'INDIVIDUAL',
      contactPreference: 'EMAIL',
    },
  });

  // ========================================================================
  // 6. Create User Settings
  // ========================================================================
  await prisma.userSettings.create({
    data: {
      userId: user.id,
      language: 'EN',
      theme: 'LIGHT',
    },
  });

  // ========================================================================
  // 7. Log Action
  // ========================================================================
  await prisma.systemLog.create({
    data: {
      action: 'DATA_CREATE',
      resourceType: 'USER',
      resourceId: user.id,
      description: `New user account created: ${fullName} (${role})`,
      status: 'SUCCESS',
      userId: user.id,
    },
  });

  // ========================================================================
  // 8. Return User (NO password)
  // ========================================================================
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
  };
}

// ============================================================================
// User Retrieval
// ============================================================================

/**
 * Get user by email (for login)
 */
export async function getUserByEmail(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      settings: true,
    },
  });

  return user;
}

/**
 * Get user by ID
 */
export async function getUserById(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      settings: true,
    },
  });

  return user;
}

/**
 * Get user with role-specific data
 */
export async function getUserWithRoleData(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      settings: true,
      manager: true,
      employee: true,
      client: true,
    },
  });

  return user;
}

// ============================================================================
// User Updates (Future)
// ============================================================================

/**
 * Update user profile
 */
export async function updateUserProfile(
  userId: string,
  updates: {
    fullName?: string;
    phone?: string;
    avatar?: string;
  }
) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: updates,
  });

  return user;
}

/**
 * Change user password
 */
export async function changePassword(userId: string, newPassword: string) {
  const hashedPassword = await hashPassword(newPassword);

  const user = await prisma.user.update({
    where: { id: userId },
    data: { password: hashedPassword, lastLogout: new Date() },
  });

  // Log password change
  await prisma.systemLog.create({
    data: {
      action: 'USER_ACCOUNT_CHANGE',
      resourceType: 'USER',
      resourceId: userId,
      description: 'Password changed',
      status: 'SUCCESS',
      userId: userId,
    },
  });

  return user;
}

// ============================================================================
// Admin Operations
// ============================================================================

/**
 * Create admin user (requires existing admin authentication)
 */
export async function createAdminUser(
  requestingUserId: string,
  payload: CreateUserPayload
) {
  // Verify requesting user is admin
  const requestingUser = await prisma.user.findUnique({
    where: { id: requestingUserId },
  });

  if (!requestingUser || requestingUser.role !== 'ADMIN') {
    throw {
      status: 403,
      message: 'Only administrators can create other admin accounts',
    };
  }

  // Check email uniqueness
  const existingUser = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (existingUser) {
    throw {
      status: 409,
      message: `Email already registered: ${payload.email}`,
    };
  }

  // Hash password
  const hashedPassword = await hashPassword(payload.password);

  // Create admin user
  const adminUser = await prisma.user.create({
    data: {
      email: payload.email,
      password: hashedPassword,
      fullName: payload.fullName,
      phone: payload.phone || null,
      role: 'ADMIN',
      isActive: true,
    },
  });

  // Create settings
  await prisma.userSettings.create({
    data: {
      userId: adminUser.id,
    },
  });

  // Log action
  await prisma.systemLog.create({
    data: {
      action: 'USER_ACCOUNT_CHANGE',
      resourceType: 'USER',
      resourceId: adminUser.id,
      description: `Admin account created by ${requestingUser.email}`,
      status: 'SUCCESS',
      userId: requestingUserId,
    },
  });

  return {
    id: adminUser.id,
    email: adminUser.email,
    fullName: adminUser.fullName,
    role: adminUser.role,
  };
}
