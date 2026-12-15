import nodemailer from 'nodemailer';

// ============================================================================
// EMAIL SERVICE - Send OTP via email
// ============================================================================

interface EmailOptions {
  from?: string;
  to: string;
  subject: string;
  html: string;
}

function isEmailSendingEnabled(): boolean {
  const explicit = process.env.ENABLE_EMAILS;

  if (explicit !== undefined) {
    return explicit === 'true';
  }

  // Safe default: disable outbound emails outside production unless explicitly enabled.
  return process.env.NODE_ENV === 'production';
}

function logEmailSkipped(kind: string, recipient: string) {
  console.log(
    `[EMAIL_DISABLED] Skipped ${kind} email to ${recipient}. Set ENABLE_EMAILS=true to enable.`
  );
}

/**
 * Create email transporter using SMTP
 * @returns Nodemailer transporter
 */
function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.hostinger.com',
    port: parseInt(process.env.SMTP_PORT || '465'),
    secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Send OTP email to user
 * @param email - Recipient email address
 * @param otp - One-time password (6 digits)
 * @param userName - User's full name for personalization
 * @returns True if email sent successfully, false otherwise
 */
export async function sendOTPEmail(
  email: string,
  otp: string,
  userName: string = 'User'
): Promise<boolean> {
  if (!isEmailSendingEnabled()) {
    logEmailSkipped('OTP', email);
    return true;
  }

  try {
    console.log('=== Starting OTP Email Send ===');
    console.log('SMTP Host:', process.env.SMTP_HOST);
    console.log('SMTP Port:', process.env.SMTP_PORT);
    console.log('SMTP User:', process.env.SMTP_USER);
    console.log('SMTP Secure:', process.env.SMTP_SECURE);
    console.log('SMTP From:', process.env.SMTP_FROM || process.env.SMTP_USER);
    console.log('Recipient:', email);
    
    const transporter = createTransporter();

    const html = generateOTPEmailHTML(otp, userName);

    const mailOptions: EmailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: 'Password Reset Code - MMM Legal',
      html,
    };

    console.log('Sending OTP email...');
    const info = await transporter.sendMail(mailOptions);

    console.log('✓ OTP email sent successfully:', info.messageId);
    return true;
  } catch (error: any) {
    console.error('❌ Error sending OTP email:');
    console.error('Error Code:', error.code);
    console.error('Error Message:', error.message);
    console.error('Full Error:', error);
    return false;
  }
}

/**
 * Generate secure random password
 * @param length - Password length (default: 12)
 * @returns Secure random password with uppercase, lowercase, numbers, and symbols
 */
export function generateSecurePassword(length: number = 12): string {
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const numbers = '0123456789';
  const symbols = '!@#$%^&*';

  const allChars = uppercase + lowercase + numbers + symbols;
  let password = '';

  // Ensure password has at least one of each character type
  password += uppercase[Math.floor(Math.random() * uppercase.length)];
  password += lowercase[Math.floor(Math.random() * lowercase.length)];
  password += numbers[Math.floor(Math.random() * numbers.length)];
  password += symbols[Math.floor(Math.random() * symbols.length)];

  // Fill the rest randomly
  for (let i = password.length; i < length; i++) {
    password += allChars[Math.floor(Math.random() * allChars.length)];
  }

  // Shuffle the password
  return password.split('').sort(() => Math.random() - 0.5).join('');
}

/**
 * Send credentials email to new manager/employee
 * @param email - Recipient email address
 * @param fullName - User's full name
 * @param password - The temporary password
 * @param role - User role (MANAGER or EMPLOYEE)
 * @returns True if email sent successfully, false otherwise
 */
export async function sendCredentialsEmail(
  email: string,
  fullName: string,
  password: string,
  role: string = 'MANAGER'
): Promise<boolean> {
  if (!isEmailSendingEnabled()) {
    logEmailSkipped('credentials', email);
    return true;
  }

  try {
    console.log('=== Starting Credentials Email Send ===');
    console.log('SMTP Host:', process.env.SMTP_HOST);
    console.log('SMTP Port:', process.env.SMTP_PORT);
    console.log('Recipient:', email);
    
    const transporter = createTransporter();

    const html = generateCredentialsEmailHTML(email, password, fullName, role);

    const mailOptions: EmailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: `Your MMM Legal ${role} Account - Login Credentials`,
      html,
    };

    console.log('Sending credentials email to:', email);
    const info = await transporter.sendMail(mailOptions);

    console.log('✓ Credentials email sent successfully:', info.messageId);
    return true;
  } catch (error: any) {
    console.error('❌ Error sending credentials email:');
    console.error('Error Code:', error.code);
    console.error('Error Message:', error.message);
    console.error('Full Error:', error);
    return false;
  }
}

/**
 * Generate credentials email template
 * @param email - User's email
 * @param password - Temporary password
 * @param userName - User's full name
 * @param role - User role
 * @returns HTML email content
 */
function generateCredentialsEmailHTML(
  email: string,
  password: string,
  userName: string,
  role: string
): string {
  const currentYear = new Date().getFullYear();

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Account Created</title>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background-color: #f5f5f5;
          margin: 0;
          padding: 0;
        }
        .email-container {
          max-width: 600px;
          margin: 20px auto;
          background-color: #ffffff;
          border-radius: 8px;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
          overflow: hidden;
        }
        .header {
          background: linear-gradient(135deg, #0F3B2E 0%, #1a5c47 100%);
          padding: 30px 20px;
          text-align: center;
          color: #ffffff;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
          font-weight: 600;
        }
        .content {
          padding: 30px 20px;
        }
        .greeting {
          font-size: 16px;
          color: #333333;
          margin-bottom: 20px;
        }
        .message {
          font-size: 14px;
          color: #666666;
          line-height: 1.6;
          margin-bottom: 20px;
        }
        .credentials-section {
          background-color: #f9f9f9;
          border-left: 4px solid #0F3B2E;
          padding: 20px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .credential-row {
          margin: 12px 0;
          font-size: 14px;
        }
        .credential-label {
          color: #666666;
          font-weight: 500;
          margin-bottom: 4px;
        }
        .credential-value {
          color: #0F3B2E;
          font-family: 'Courier New', monospace;
          padding: 8px;
          background-color: #e8f5f1;
          border-radius: 3px;
          word-break: break-all;
          font-weight: 600;
        }
        .security-notice {
          background-color: #fff3cd;
          border: 1px solid #ffc107;
          padding: 12px;
          border-radius: 4px;
          font-size: 13px;
          color: #856404;
          margin-top: 20px;
          line-height: 1.5;
        }
        .footer {
          background-color: #f5f5f5;
          padding: 20px;
          text-align: center;
          font-size: 12px;
          color: #999999;
          border-top: 1px solid #eeeeee;
        }
        .footer a {
          color: #0F3B2E;
          text-decoration: none;
        }
        .divider {
          height: 1px;
          background-color: #eeeeee;
          margin: 20px 0;
        }
      </style>
    </head>
    <body>
      <div class="email-container">
        <div class="header">
          <h1>MMM Legal</h1>
        </div>
        
        <div class="content">
          <div class="greeting">
            Welcome to MMM Legal, ${userName}!
          </div>
          
          <div class="message">
            Your ${role} account has been successfully created by your administrator. Use the credentials below to log in to the MMM Legal system.
          </div>
          
          <div class="credentials-section">
            <div class="credential-row">
              <div class="credential-label">Email/Username:</div>
              <div class="credential-value">${email}</div>
            </div>
            <div class="credential-row">
              <div class="credential-label">Temporary Password:</div>
              <div class="credential-value">${password}</div>
            </div>
          </div>
          
          <div class="security-notice">
            <strong>⚠️ Important:</strong>
            <ul style="margin: 8px 0; padding-left: 20px;">
              <li>Keep your credentials secure and do not share them with anyone</li>
              <li>We recommend changing your password after your first login</li>
              <li>Never share your password via email or chat</li>
            </ul>
          </div>
          
          <div class="message">
            If you didn't expect this email or have any questions, please contact your administrator immediately.
          </div>
          
          <div class="divider"></div>
          
          <div class="message">
            <strong>Login URL:</strong> https://mmmlegal.com/login
          </div>
        </div>
        
        <div class="footer">
          <p>© ${currentYear} MMM Legal. All rights reserved.</p>
          <p>
            <a href="https://mmmlegal.com">Visit Website</a> | 
            <a href="https://mmmlegal.com/privacy">Privacy Policy</a> | 
            <a href="https://mmmlegal.com/terms">Terms of Service</a>
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}

/**
 * Generate HTML email template for OTP
 * @param otp - One-time password
 * @param userName - User's full name
 * @returns HTML email content
 */
function generateOTPEmailHTML(otp: string, userName: string): string {
  const currentYear = new Date().getFullYear();

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Password Reset Code</title>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background-color: #f5f5f5;
          margin: 0;
          padding: 0;
        }
        .email-container {
          max-width: 600px;
          margin: 20px auto;
          background-color: #ffffff;
          border-radius: 8px;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
          overflow: hidden;
        }
        .header {
          background: linear-gradient(135deg, #1a3a52 0%, #2d5a8c 100%);
          padding: 30px 20px;
          text-align: center;
          color: #ffffff;
        }
        .header h1 {
          margin: 0;
          font-size: 24px;
          font-weight: 600;
        }
        .content {
          padding: 30px 20px;
        }
        .greeting {
          font-size: 16px;
          color: #333333;
          margin-bottom: 20px;
        }
        .message {
          font-size: 14px;
          color: #666666;
          line-height: 1.6;
          margin-bottom: 20px;
        }
        .otp-section {
          background-color: #f9f9f9;
          border-left: 4px solid #2d5a8c;
          padding: 20px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .otp-label {
          font-size: 12px;
          color: #999999;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-bottom: 10px;
        }
        .otp-code {
          font-size: 28px;
          font-weight: bold;
          color: #2d5a8c;
          letter-spacing: 4px;
          text-align: center;
          font-family: 'Courier New', monospace;
        }
        .expiry-notice {
          font-size: 12px;
          color: #e74c3c;
          text-align: center;
          margin-top: 10px;
        }
        .security-notice {
          background-color: #fff3cd;
          border: 1px solid #ffc107;
          padding: 12px;
          border-radius: 4px;
          font-size: 13px;
          color: #856404;
          margin-top: 20px;
          line-height: 1.5;
        }
        .footer {
          background-color: #f5f5f5;
          padding: 20px;
          text-align: center;
          font-size: 12px;
          color: #999999;
          border-top: 1px solid #eeeeee;
        }
        .footer a {
          color: #2d5a8c;
          text-decoration: none;
        }
        .divider {
          height: 1px;
          background-color: #eeeeee;
          margin: 20px 0;
        }
      </style>
    </head>
    <body>
      <div class="email-container">
        <div class="header">
          <h1>MMM Legal</h1>
        </div>
        
        <div class="content">
          <div class="greeting">
            Hi ${userName},
          </div>
          
          <div class="message">
            We received a request to reset the password for your MMM Legal account. Use the code below to verify your identity and create a new password.
          </div>
          
          <div class="otp-section">
            <div class="otp-label">Your Password Reset Code:</div>
            <div class="otp-code">${otp}</div>
            <div class="expiry-notice">This code expires in 10 minutes</div>
          </div>
          
          <div class="security-notice">
            <strong>Security Notice:</strong> Never share this code with anyone. Our team will never ask you for this code. If you didn't request a password reset, please ignore this email or contact support immediately.
          </div>
          
          <div class="divider"></div>
          
          <div class="message">
            If you're having trouble with the password reset process, please contact our support team at support@mmmlegal.com
          </div>
        </div>
        
        <div class="footer">
          <p>© ${currentYear} MMM Legal. All rights reserved.</p>
          <p>
            <a href="https://mmmlegal.com">Visit Website</a> | 
            <a href="https://mmmlegal.com/privacy">Privacy Policy</a> | 
            <a href="https://mmmlegal.com/terms">Terms of Service</a>
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}

interface UrgentNotificationEmailInput {
  to: string;
  userName?: string;
  title: string;
  description: string;
  actionUrl?: string | null;
}

/**
 * Send urgent alert email for high-priority notifications.
 */
export async function sendUrgentNotificationEmail(
  input: UrgentNotificationEmailInput
): Promise<boolean> {
  if (!isEmailSendingEnabled()) {
    logEmailSkipped('urgent notification', input.to);
    return true;
  }

  try {
    const transporter = createTransporter();

    const html = generateUrgentNotificationEmailHTML({
      userName: input.userName || 'User',
      title: input.title,
      description: input.description,
      actionUrl: input.actionUrl || null,
    });

    const mailOptions: EmailOptions = {
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: input.to,
      subject: `Urgent Alert - ${input.title}`,
      html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('✓ Urgent notification email sent:', info.messageId);
    return true;
  } catch (error: any) {
    console.error('❌ Failed to send urgent notification email:', error?.message || error);
    return false;
  }
}

function generateUrgentNotificationEmailHTML(input: {
  userName: string;
  title: string;
  description: string;
  actionUrl: string | null;
}): string {
  const currentYear = new Date().getFullYear();
  const appBaseUrl = (process.env.APP_BASE_URL || '').replace(/\/+$/, '');
  const resolvedActionUrl =
    input.actionUrl && appBaseUrl
      ? `${appBaseUrl}${input.actionUrl.startsWith('/') ? '' : '/'}${input.actionUrl}`
      : input.actionUrl;

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Urgent Notification</title>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          background-color: #f5f5f5;
          margin: 0;
          padding: 0;
        }
        .container {
          max-width: 620px;
          margin: 24px auto;
          background-color: #ffffff;
          border-radius: 10px;
          overflow: hidden;
          box-shadow: 0 6px 22px rgba(0, 0, 0, 0.1);
        }
        .header {
          background: linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%);
          color: #ffffff;
          padding: 22px;
          text-align: center;
          font-size: 20px;
          font-weight: 700;
        }
        .content {
          padding: 24px;
          color: #1f2937;
        }
        .alert-box {
          border: 1px solid #fecaca;
          background-color: #fef2f2;
          border-radius: 8px;
          padding: 16px;
          margin: 18px 0;
        }
        .alert-title {
          font-size: 16px;
          font-weight: 700;
          color: #7f1d1d;
          margin-bottom: 8px;
        }
        .alert-desc {
          font-size: 14px;
          line-height: 1.6;
          color: #4b5563;
        }
        .cta {
          margin-top: 18px;
          display: inline-block;
          background-color: #0f3b2e;
          color: #ffffff !important;
          text-decoration: none;
          padding: 10px 16px;
          border-radius: 8px;
          font-size: 14px;
          font-weight: 600;
        }
        .footer {
          border-top: 1px solid #e5e7eb;
          padding: 16px 24px;
          color: #9ca3af;
          font-size: 12px;
          text-align: center;
          background-color: #fafafa;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">Urgent System Alert</div>
        <div class="content">
          <p>Hi ${input.userName},</p>
          <p>An urgent event requires your attention.</p>

          <div class="alert-box">
            <div class="alert-title">${input.title}</div>
            <div class="alert-desc">${input.description}</div>
          </div>

          ${
            resolvedActionUrl
              ? `<a class="cta" href="${resolvedActionUrl}">Open in Dashboard</a>`
              : ''
          }

          <p style="margin-top: 18px; font-size: 13px; color: #6b7280;">
            This message was generated automatically by MMM Legal CRM.
          </p>
        </div>
        <div class="footer">© ${currentYear} MMM Legal. All rights reserved.</div>
      </div>
    </body>
    </html>
  `;
}
