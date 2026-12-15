import { Request, Response } from 'express';
import { createUserFromSignup, getUserByEmail, createAdminUser } from '../services/userService';
import { sendCredentialsEmail } from '../services/emailService';
import {
  generateToken,
  verifyPassword,
  isValidEmail,
  validatePasswordStrength,
  isValidRole,
  hashPassword,
} from '../lib/auth';
import { prisma } from '../lib/prisma';
import {
  requestPasswordReset,
  verifyOTPCode,
  resetPassword,
} from '../services/passwordResetService';
import { recordSystemEventSafe } from '../services/systemAuditService';

const VALID_CONTACT_PREFERENCES = ['EMAIL', 'PHONE', 'WHATSAPP', 'SMS'];

function mapProfileResponse(user: any) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    joinDate: user.joinDate,
    createdAt: user.createdAt,
    employee: user.employee
      ? {
          jobTitle: user.employee.jobTitle,
          department: user.employee.department,
          managerName: user.employee.manager?.user?.fullName || null,
        }
      : null,
    manager: user.manager
      ? {
          department: user.manager.department,
          teamSize: user.manager._count?.managedEmployees || 0,
        }
      : null,
    client: user.client
      ? {
          companyName: user.client.companyName,
          address: user.client.address,
          contactPreference: user.client.contactPreference,
          clientType: user.client.clientType,
        }
      : null,
  };
}

async function getUserWithProfile(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      employee: {
        select: {
          jobTitle: true,
          department: true,
          manager: {
            select: {
              user: {
                select: {
                  fullName: true,
                },
              },
            },
          },
        },
      },
      manager: {
        select: {
          department: true,
          _count: {
            select: {
              managedEmployees: true,
            },
          },
        },
      },
      client: {
        select: {
          companyName: true,
          address: true,
          contactPreference: true,
          clientType: true,
        },
      },
    },
  });
}

// ============================================================================
// GET /api/auth/me - Get current authenticated profile
// ============================================================================
export async function getCurrentUserProfile(req: Request, res: Response) {
  try {
    const requestUser = (req as any).user;

    if (!requestUser?.userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const user = await getUserWithProfile(requestUser.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Profile fetched successfully',
      data: mapProfileResponse(user),
    });
  } catch (error: any) {
    console.error('Get current profile error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch profile',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// PUT /api/auth/me - Update current authenticated profile
// ============================================================================
export async function updateCurrentUserProfile(req: Request, res: Response) {
  try {
    const requestUser = (req as any).user;

    if (!requestUser?.userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const {
      fullName,
      email,
      phone,
      currentPassword,
      newPassword,
      confirmPassword,
      jobTitle,
      department,
      companyName,
      address,
      contactPreference,
    } = req.body || {};

    const existingUser = await prisma.user.findUnique({
      where: { id: requestUser.userId },
      include: {
        employee: true,
        manager: true,
        client: true,
      },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    if (fullName !== undefined) {
      const trimmedFullName = String(fullName).trim();
      if (!trimmedFullName || trimmedFullName.length > 255) {
        return res.status(400).json({
          success: false,
          message: 'Full name must be between 1 and 255 characters',
        });
      }
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (normalizedEmail !== existingUser.email) {
        return res.status(400).json({
          success: false,
          message: 'Email address cannot be changed from profile settings',
        });
      }
    }

    const wantsPasswordChange =
      currentPassword !== undefined ||
      newPassword !== undefined ||
      confirmPassword !== undefined;

    let nextHashedPassword: string | undefined;

    if (wantsPasswordChange) {
      if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({
          success: false,
          message:
            'currentPassword, newPassword, and confirmPassword are required to change password',
        });
      }

      const isCurrentPasswordValid = await verifyPassword(
        String(currentPassword),
        existingUser.password
      );

      if (!isCurrentPasswordValid) {
        return res.status(400).json({
          success: false,
          message: 'Current password is incorrect',
        });
      }

      if (String(newPassword) !== String(confirmPassword)) {
        return res.status(400).json({
          success: false,
          message: 'New passwords do not match',
        });
      }

      const passwordValidation = validatePasswordStrength(String(newPassword));
      if (!passwordValidation.isValid) {
        return res.status(400).json({
          success: false,
          message: passwordValidation.message,
        });
      }

      nextHashedPassword = await hashPassword(String(newPassword));
    }

    if (
      contactPreference !== undefined &&
      !VALID_CONTACT_PREFERENCES.includes(String(contactPreference))
    ) {
      return res.status(400).json({
        success: false,
        message: `contactPreference must be one of: ${VALID_CONTACT_PREFERENCES.join(', ')}`,
      });
    }

    if (
      requestUser.role === 'EMPLOYEE' &&
      jobTitle !== undefined &&
      !String(jobTitle).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'jobTitle cannot be empty',
      });
    }

    if (
      (requestUser.role === 'EMPLOYEE' || requestUser.role === 'MANAGER') &&
      department !== undefined &&
      !String(department).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'department cannot be empty',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: requestUser.userId },
        data: {
          fullName:
            fullName !== undefined ? String(fullName).trim() : undefined,
          phone:
            phone !== undefined
              ? String(phone).trim() || null
              : undefined,
          password: nextHashedPassword || undefined,
          // A password change ends every other session (old tokens are rejected).
          lastLogout: nextHashedPassword ? new Date() : undefined,
        },
      });

      if (requestUser.role === 'EMPLOYEE' && existingUser.employee) {
        const employeeData: any = {};
        if (jobTitle !== undefined) employeeData.jobTitle = String(jobTitle).trim();
        if (department !== undefined) employeeData.department = String(department).trim();

        if (Object.keys(employeeData).length > 0) {
          await tx.employee.update({
            where: { id: requestUser.userId },
            data: employeeData,
          });
        }
      }

      if (requestUser.role === 'MANAGER' && existingUser.manager) {
        if (department !== undefined) {
          await tx.manager.update({
            where: { id: requestUser.userId },
            data: {
              department: String(department).trim(),
            },
          });
        }
      }

      if (requestUser.role === 'CLIENT') {
        const clientData: any = {};
        if (companyName !== undefined) {
          clientData.companyName = String(companyName).trim() || null;
        }
        if (address !== undefined) {
          clientData.address = String(address).trim() || null;
        }
        if (contactPreference !== undefined) {
          clientData.contactPreference = String(contactPreference);
        }

        if (Object.keys(clientData).length > 0) {
          if (existingUser.client) {
            await tx.client.update({
              where: { id: requestUser.userId },
              data: clientData,
            });
          } else {
            await tx.client.create({
              data: {
                id: requestUser.userId,
                ...clientData,
              },
            });
          }
        }
      }
    });

    const updatedUser = await getUserWithProfile(requestUser.userId);

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found after update',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: mapProfileResponse(updatedUser),
    });
  } catch (error: any) {
    console.error('Update current profile error:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to update profile',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/signup - Create new user account
// ============================================================================

export async function signup(req: Request, res: Response) {
  try {
    // ✅ NOTE: Public signup is for CLIENT role only
    // Employee/Manager/Admin accounts must be created by admin via dedicated endpoints
    const { email, password, confirmPassword, fullName, phone, companyName } = req.body;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!email || !password || !fullName) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: email, password, fullName',
      });
    }

    // ====================================================================
    // 2. Validate Email Format
    // ====================================================================
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format',
      });
    }

    // ====================================================================
    // 3. Validate Password Match
    // ====================================================================
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match',
      });
    }

    // ====================================================================
    // 4. Validate Password Strength
    // ====================================================================
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({
        success: false,
        message: passwordValidation.message,
      });
    }

    // ====================================================================
    // 5. Validate Full Name
    // ====================================================================
    if (fullName.trim().length === 0 || fullName.length > 255) {
      return res.status(400).json({
        success: false,
        message: 'Full name must be between 1 and 255 characters',
      });
    }

    // ====================================================================
    // 6. Create User with CLIENT role (hardcoded, not user-selectable)
    // ====================================================================
    const user = await createUserFromSignup({
      email,
      password,
      fullName,
      phone: phone || undefined,
      role: 'CLIENT', // ✅ Always CLIENT for public signup
      companyName: companyName || undefined,
    });

    // ====================================================================
    // 7. Send credentials email for new account
    // ====================================================================
    const emailSent = await sendCredentialsEmail(user.email, user.fullName, password, 'CLIENT');

    // ====================================================================
    // 8. Generate JWT Token
    // ====================================================================
    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    // ====================================================================
    // 9. Return Success Response
    // ====================================================================
    return res.status(201).json({
      success: true,
      message: 'Account created successfully' + (emailSent ? ' and credentials sent via email' : ''),
      data: {
        user,
        token,
      },
      emailSent,
    });
  } catch (error: any) {
    console.error('Signup error:', error);

    // Handle custom errors from userService
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    // Handle database errors
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
      });
    }

    // Generic error
    return res.status(500).json({
      success: false,
      message: 'An error occurred during signup. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}
// ============================================================================
// POST /api/auth/admin-login - Admin-only authentication
// ============================================================================

export async function adminLogin(req: Request, res: Response) {
  try {
    const { email, password } = req.body;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!email || !password) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        description: 'Admin login failed: missing email or password',
        status: 'FAILED',
      });

      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // ====================================================================
    // 2. Get User by Email
    // ====================================================================
    const user = await getUserByEmail(email);

    if (!user) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        description: `Admin login failed for ${email}: user not found`,
        status: 'FAILED',
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // ====================================================================
    // 3. Verify User is Admin
    // ====================================================================
    if (user.role !== 'ADMIN') {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
        userId: user.id,
        description: `Admin login denied for ${user.email}: non-admin role ${user.role}`,
        status: 'FAILED',
      });

      return res.status(403).json({
        success: false,
        message: 'Only administrators can login here. Please use the regular login.',
      });
    }

    // ====================================================================
    // 4. Verify Password
    // ====================================================================
    const isPasswordValid = await verifyPassword(password, user.password);

    if (!isPasswordValid) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
        userId: user.id,
        description: `Admin login failed for ${user.email}: invalid password`,
        status: 'FAILED',
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // ====================================================================
    // 5. Check if User is Active
    // ====================================================================
    if (!user.isActive) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
        userId: user.id,
        description: `Admin login blocked for disabled account ${user.email}`,
        status: 'FAILED',
      });

      return res.status(403).json({
        success: false,
        message: 'Account is disabled. Contact administrator.',
      });
    }

    // ====================================================================
    // 6. Update Last Login
    // ====================================================================
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    // ====================================================================
    // 7. Generate JWT Token
    // ====================================================================
    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    await recordSystemEventSafe({
      action: 'LOGIN',
      resourceType: 'USER',
      resourceId: user.id,
      userId: user.id,
      description: `Admin login successful for ${user.email}`,
    });

    // ====================================================================
    // 8. Return Success Response
    // ====================================================================
    return res.status(200).json({
      success: true,
      message: 'Admin login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
        token,
      },
    });
  } catch (error: any) {
    console.error('Admin login error:', error);

    return res.status(500).json({
      success: false,
      message: 'An error occurred during admin login. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/login - Authenticate user
// ============================================================================

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!email || !password) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        description: 'Login failed: missing email or password',
        status: 'FAILED',
      });

      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // ====================================================================
    // 2. Get User by Email
    // ====================================================================
    const user = await getUserByEmail(email);

    if (!user) {
  
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        description: `Login failed for ${email}: user not found`,
        status: 'FAILED',
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }


    // ====================================================================
    // 3. Verify Password
    // ====================================================================
    const isPasswordValid = await verifyPassword(password, user.password);

    if (!isPasswordValid) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
        userId: user.id,
        description: `Login failed for ${user.email}: invalid password`,
        status: 'FAILED',
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // ====================================================================
    // 4. Check if User is Active
    // ====================================================================
    if (!user.isActive) {
      await recordSystemEventSafe({
        action: 'LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
        userId: user.id,
        description: `Login blocked for disabled account ${user.email}`,
        status: 'FAILED',
      });

      return res.status(403).json({
        success: false,
        message: 'Account is disabled. Contact administrator.',
      });
    }

    // ====================================================================
    // 5. Update Last Login
    // ====================================================================
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    // ====================================================================
    // 6. Generate JWT Token
    // ====================================================================
    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    await recordSystemEventSafe({
      action: 'LOGIN',
      resourceType: 'USER',
      resourceId: user.id,
      userId: user.id,
      description: `Login successful for ${user.email}`,
    });

    // ====================================================================
    // 7. Return Success Response
    // ====================================================================
    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
        token,
      },
    });
  } catch (error: any) {
    console.error('Login error:', error);

    return res.status(500).json({
      success: false,
      message: 'An error occurred during login. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/verify - Verify JWT token
// ============================================================================

export async function verifyTokenEndpoint(req: Request, res: Response) {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token provided',
      });
    }

    // Token verification happens in middleware
    // If request reaches here, token is valid
    return res.status(200).json({
      success: true,
      message: 'Token is valid',
    });
  } catch (error: any) {
    console.error('Token verification error:', error);

    return res.status(500).json({
      success: false,
      message: 'Token verification failed',
    });
  }
}

// ============================================================================
// POST /api/auth/create-admin - Create new admin account (ADMIN only)
// ============================================================================

export async function createAdmin(req: Request, res: Response) {
  try {
    // ====================================================================
    // 1. Check Admin Authorization (middleware should verify this)
    // ====================================================================
    const requestUser = (req as any).user; // Set by auth middleware

    if (!requestUser) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    if (requestUser.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can create new admin accounts',
      });
    }

    // ====================================================================
    // 2. Validate Required Fields
    // ====================================================================
    const { email, password, confirmPassword, fullName } = req.body;

    if (!email || !password || !fullName) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: email, password, fullName',
      });
    }

    // ====================================================================
    // 3. Validate Email Format
    // ====================================================================
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format',
      });
    }

    // ====================================================================
    // 4. Validate Password Match
    // ====================================================================
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match',
      });
    }

    // ====================================================================
    // 5. Validate Password Strength
    // ====================================================================
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      return res.status(400).json({
        success: false,
        message: passwordValidation.message,
      });
    }

    // ====================================================================
    // 6. Validate Full Name
    // ====================================================================
    if (fullName.trim().length === 0 || fullName.length > 255) {
      return res.status(400).json({
        success: false,
        message: 'Full name must be between 1 and 255 characters',
      });
    }

    // ====================================================================
    // 7. Create Admin User (calls userService)
    // ====================================================================
    const user = await createAdminUser(requestUser.userId, {
      email,
      password,
      fullName,
      role: 'ADMIN',
    });

    // ====================================================================
    // 8. Generate JWT Token
    // ====================================================================
    const token = generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    // ====================================================================
    // 9. Log to SystemLog
    // ====================================================================
    await recordSystemEventSafe({
      action: 'DATA_CREATE',
      resourceType: 'USER',
      resourceId: user.id,
      userId: requestUser.userId,
      description: `Created new admin account: ${email}`,
      changes: {
        createdUserId: user.id,
        createdUserEmail: user.email,
      },
    });

    // ====================================================================
    // 10. Return Success Response
    // ====================================================================
    return res.status(201).json({
      success: true,
      message: 'Admin account created successfully',
      data: {
        user,
        token,
      },
    });
  } catch (error: any) {
    console.error('Create admin error:', error);

    // Handle custom errors
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    // Handle email already exists
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
      });
    }

    // Generic error
    return res.status(500).json({
      success: false,
      message: 'An error occurred while creating admin account. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/logout - Logout user (destroy token and session)
// ============================================================================

export async function logout(req: Request, res: Response) {
  try {
    const requestUser = (req as any).user;

    if (!requestUser) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Revoke this token (and any other copies) by stamping the logout time.
    await prisma.user.update({
      where: { id: requestUser.userId },
      data: { lastLogout: new Date() },
    });

    await recordSystemEventSafe({
      action: 'LOGOUT',
      resourceType: 'USER',
      resourceId: requestUser.userId,
      userId: requestUser.userId,
      description: `Logout successful for ${requestUser.email}`,
    });

    // ====================================================================
    // 2. Return Success Response (Token is destroyed on frontend)
    // ====================================================================
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
      data: {
        logout_time: new Date().toISOString(),
        user_email: requestUser.email,
      },
    });
  } catch (error: any) {
    console.error('Logout error:', error);

    return res.status(500).json({
      success: false,
      message: 'An error occurred during logout. Please try again.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/forgot-password - Request password reset with OTP
// ============================================================================

export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body;

    // ====================================================================
    // 1. Validate Email Field
    // ====================================================================
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required',
      });
    }

    // ====================================================================
    // 2. Validate Email Format
    // ====================================================================
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format',
      });
    }

    // ====================================================================
    // 3. Request Password Reset (generates OTP and sends email)
    // ====================================================================
    const result = await requestPasswordReset(email);

    // Generic response to prevent email enumeration
    return res.status(200).json({
      success: result.success,
      message: result.message,
    });
  } catch (error: any) {
    console.error('Forgot password error:', error);

    return res.status(500).json({
      success: false,
      message: 'An error occurred. Please try again later.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/verify-otp - Verify OTP code during password reset
// ============================================================================

export async function verifyOTPEndpoint(req: Request, res: Response) {
  try {
    const { email, otp } = req.body;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Email and OTP code are required',
      });
    }

    // ====================================================================
    // 2. Validate Email Format
    // ====================================================================
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format',
      });
    }

    // ====================================================================
    // 3. Validate OTP Format (should be 6 digits)
    // ====================================================================
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: 'OTP must be 6 digits',
      });
    }

    // ====================================================================
    // 4. Verify OTP
    // ====================================================================
    const result = await verifyOTPCode(email, otp);

    return res.status(result.success ? 200 : 400).json({
      success: result.success,
      message: result.message,
    });
  } catch (error: any) {
    console.error('Verify OTP error:', error);

    return res.status(500).json({
      success: false,
      message: 'An error occurred. Please try again later.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}

// ============================================================================
// POST /api/auth/reset-password - Reset password with verified OTP
// ============================================================================

export async function resetPasswordEndpoint(req: Request, res: Response) {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body;

    // ====================================================================
    // 1. Validate Required Fields
    // ====================================================================
    if (!email || !otp || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email, OTP, new password, and confirmation are required',
      });
    }

    // ====================================================================
    // 2. Validate Email Format
    // ====================================================================
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format',
      });
    }

    // ====================================================================
    // 3. Validate OTP Format (should be 6 digits)
    // ====================================================================
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: 'OTP must be 6 digits',
      });
    }

    // ====================================================================
    // 4. Validate Password Match
    // ====================================================================
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match',
      });
    }

    // ====================================================================
    // 5. Validate Password Strength
    // ====================================================================
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      return res.status(400).json({
        success: false,
        message: passwordValidation.message,
      });
    }

    // ====================================================================
    // 6. Reset Password
    // ====================================================================
    const result = await resetPassword(email, otp, newPassword);

    return res.status(result.success ? 200 : 400).json({
      success: result.success,
      message: result.message,
    });
  } catch (error: any) {
    console.error('Reset password error:', error);

    return res.status(500).json({
      success: false,
      message: 'An error occurred. Please try again later.',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
}
