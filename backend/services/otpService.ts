import crypto from 'crypto';
import bcrypt from 'bcrypt';

// ============================================================================
// OTP SERVICE - Generate, hash, and verify one-time passwords
// ============================================================================

/**
 * Generate a 6-digit OTP
 * @returns 6-digit OTP as string
 */
export function generateOTP(): string {
  return crypto.randomInt(0, 1000000).toString().padStart(6, '0');
}

/**
 * Hash an OTP using bcrypt
 * @param otp - Plain text OTP
 * @returns Hashed OTP
 */
export async function hashOTP(otp: string): Promise<string> {
  const saltRounds = 10;
  return bcrypt.hash(otp, saltRounds);
}

/**
 * Verify an OTP against its hash
 * @param otp - Plain text OTP to verify
 * @param otpHash - Hashed OTP from database
 * @returns True if OTP matches, false otherwise
 */
export async function verifyOTP(otp: string, otpHash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(otp, otpHash);
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return false;
  }
}

/**
 * Check if OTP has expired
 * @param expiresAt - Expiration timestamp from database
 * @returns True if OTP is expired, false otherwise
 */
export function isOTPExpired(expiresAt: Date): boolean {
  return new Date() > expiresAt;
}

/**
 * Get OTP expiration time (10 minutes from now)
 * @returns DateTime 10 minutes in the future
 */
export function getOTPExpirationTime(): Date {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes
  return expiresAt;
}
