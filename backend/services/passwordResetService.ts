import { prisma } from '../lib/prisma';
import { generateOTP, hashOTP, verifyOTP, isOTPExpired, getOTPExpirationTime } from './otpService';
import { sendOTPEmail } from './emailService';
import { hashPassword } from '../lib/auth';

// ============================================================================
// PASSWORD RESET SERVICE - Manage password reset workflow
// ============================================================================

interface PasswordResetRequest {
  success: boolean;
  message: string;
}

interface OTPVerificationResult {
  success: boolean;
  message: string;
  isValid?: boolean;
}

interface PasswordResetResult {
  success: boolean;
  message: string;
}

/**
 * Request password reset - Generate OTP and send via email
 * Generic response to avoid email enumeration attacks
 * @param email - User email address
 * @returns Generic success response (even if email not found)
 */
export async function requestPasswordReset(email: string): Promise<PasswordResetRequest> {
  try {
    // Check if user exists (but don't reveal this in response)
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Generic success response to prevent email enumeration
      return {
        success: true,
        message: 'If this email exists, a password reset code has been sent.',
      };
    }

    // Generate 6-digit OTP
    const otp = generateOTP();
    const otpHash = await hashOTP(otp);

    // Create password reset record
    await prisma.passwordReset.create({
      data: {
        userId: user.id,
        otpHash,
        expiresAt: getOTPExpirationTime(),
      },
    });

    // Send OTP via email
    const emailSent = await sendOTPEmail(email, otp, user.fullName);

    if (!emailSent) {
      return {
        success: false,
        message: 'Failed to send password reset code. Please try again later.',
      };
    }

    return {
      success: true,
      message: 'If this email exists, a password reset code has been sent.',
    };
  } catch (error) {
    console.error('Error requesting password reset:', error);
    return {
      success: false,
      message: 'An error occurred. Please try again later.',
    };
  }
}

/**
 * Verify OTP code for password reset
 * @param email - User email address
 * @param otp - 6-digit OTP code from email
 * @returns Verification result
 */
export async function verifyOTPCode(email: string, otp: string): Promise<OTPVerificationResult> {
  try {
    // Get user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return {
        success: false,
        message: 'Invalid email or OTP.',
        isValid: false,
      };
    }

    // Get most recent password reset request
    const resetRequest = await prisma.passwordReset.findFirst({
      where: {
        userId: user.id,
        isUsed: false,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!resetRequest) {
      return {
        success: false,
        message: 'Invalid email or OTP.',
        isValid: false,
      };
    }

    // Check if OTP has expired
    if (isOTPExpired(resetRequest.expiresAt)) {
      return {
        success: false,
        message: 'Password reset code has expired. Please request a new one.',
        isValid: false,
      };
    }

    // Check if max attempts exceeded
    if (resetRequest.attempts >= resetRequest.maxAttempts) {
      return {
        success: false,
        message: 'Too many failed attempts. Please request a new password reset code.',
        isValid: false,
      };
    }

    // Verify OTP
    const isValid = await verifyOTP(otp, resetRequest.otpHash);

    if (!isValid) {
      // Increment attempts
      await prisma.passwordReset.update({
        where: { id: resetRequest.id },
        data: {
          attempts: resetRequest.attempts + 1,
        },
      });

      return {
        success: false,
        message: 'Invalid email or OTP.',
        isValid: false,
      };
    }

    return {
      success: true,
      message: 'OTP verified. You can now reset your password.',
      isValid: true,
    };
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return {
      success: false,
      message: 'An error occurred. Please try again later.',
      isValid: false,
    };
  }
}

/**
 * Reset password with verified OTP
 * @param email - User email address
 * @param otp - OTP code (must be verified before calling this)
 * @param newPassword - New password (must meet strength requirements)
 * @returns Reset result
 */
export async function resetPassword(
  email: string,
  otp: string,
  newPassword: string
): Promise<PasswordResetResult> {
  try {
    // Get user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return {
        success: false,
        message: 'Invalid email or OTP.',
      };
    }

    // Get most recent password reset request
    const resetRequest = await prisma.passwordReset.findFirst({
      where: {
        userId: user.id,
        isUsed: false,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!resetRequest) {
      return {
        success: false,
        message: 'Invalid email or OTP.',
      };
    }

    // Check if OTP has expired
    if (isOTPExpired(resetRequest.expiresAt)) {
      return {
        success: false,
        message: 'Password reset code has expired. Please request a new one.',
      };
    }

    // Verify OTP one more time
    const isValid = await verifyOTP(otp, resetRequest.otpHash);

    if (!isValid) {
      // Increment attempts
      await prisma.passwordReset.update({
        where: { id: resetRequest.id },
        data: {
          attempts: resetRequest.attempts + 1,
        },
      });

      return {
        success: false,
        message: 'Invalid OTP.',
      };
    }

    // Hash new password
    const hashedPassword = await hashPassword(newPassword);

    // Update user password and mark OTP as used (atomic transaction)
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          lastLogout: new Date(),
        },
      }),
      prisma.passwordReset.update({
        where: { id: resetRequest.id },
        data: {
          isUsed: true,
          usedAt: new Date(),
        },
      }),
    ]);

    return {
      success: true,
      message: 'Password reset successfully. You can now login with your new password.',
    };
  } catch (error) {
    console.error('Error resetting password:', error);
    return {
      success: false,
      message: 'An error occurred. Please try again later.',
    };
  }
}
