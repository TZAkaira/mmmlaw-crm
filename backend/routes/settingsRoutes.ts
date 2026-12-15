import express, { Request, RequestHandler, Response } from 'express';
import { Currency, Language } from '@prisma/client';
import { authMiddleware } from './authRoutes';
import { prisma } from '../lib/prisma';
import { hashPassword, validatePasswordStrength, verifyPassword } from '../lib/auth';
import { sendCredentialsEmail } from '../services/emailService';
import { recordSystemEventSafe } from '../services/systemAuditService';
import { withAuditDisabled } from '../lib/requestContext';

export const settingsRoutes = express.Router();

const requireAdmin: RequestHandler = (req, res, next) => {
  authMiddleware(req, res, () => {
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

    return next();
  });
};

const DEFAULT_NOTIFICATION_PREFERENCES = {
  email_cases: true,
  email_invoices: true,
  email_tasks: true,
  push_cases: true,
  push_invoices: true,
  push_tasks: true,
  sms_urgent: true,
  sms_payments: false,
};

const CURRENCY_VALUES: Currency[] = ['SAR', 'USD', 'EUR', 'AED', 'KWD'];
const LANGUAGE_VALUES: Language[] = ['EN', 'AR'];

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseNotificationPreferences(value: unknown) {
  const root = isRecord(value) ? value : {};

  const normalized = { ...DEFAULT_NOTIFICATION_PREFERENCES };

  for (const key of Object.keys(DEFAULT_NOTIFICATION_PREFERENCES) as Array<
    keyof typeof DEFAULT_NOTIFICATION_PREFERENCES
  >) {
    if (typeof root[key] === 'boolean') {
      normalized[key] = root[key];
    }
  }

  return normalized;
}

function parseProfileMeta(value: unknown): { bio: string; jobTitle: string } {
  const root = isRecord(value) ? value : {};
  const profile = isRecord(root.profile) ? root.profile : {};

  return {
    bio: typeof profile.bio === 'string' ? profile.bio : '',
    jobTitle: typeof profile.jobTitle === 'string' ? profile.jobTitle : '',
  };
}

function parseSystemMeta(value: unknown): { officeName: string } {
  const root = isRecord(value) ? value : {};
  const system = isRecord(root.system) ? root.system : {};

  return {
    officeName:
      typeof system.officeName === 'string' && system.officeName.trim()
        ? system.officeName.trim()
        : 'MMM Legal Group',
  };
}

function formatRelativeTime(value: Date): string {
  const diffMs = Date.now() - value.getTime();

  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;

  return value.toISOString();
}

function describeDevice(userAgent?: string | null): string {
  if (!userAgent) return 'Unknown device';

  const source = userAgent.toLowerCase();

  if (source.includes('iphone')) return 'Safari - iPhone';
  if (source.includes('ipad')) return 'Safari - iPad';
  if (source.includes('android')) return 'Android device';
  if (source.includes('edg/')) return 'Edge browser';
  if (source.includes('chrome')) return 'Chrome browser';
  if (source.includes('firefox')) return 'Firefox browser';
  if (source.includes('safari')) return 'Safari browser';

  return 'Web browser';
}

async function getOrCreateSettings(userId: string) {
  const existing = await prisma.userSettings.findUnique({
    where: { userId },
  });

  if (existing) return existing;

  return prisma.userSettings.create({
    data: {
      userId,
    },
  });
}

settingsRoutes.get('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const [user, settings, securityLogs] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: {
          employee: {
            select: {
              jobTitle: true,
            },
          },
        },
      }),
      getOrCreateSettings(userId),
      prisma.systemLog.findMany({
        where: {
          userId,
          action: {
            in: ['LOGIN', 'LOGOUT'],
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: 25,
      }),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const preferences = parseNotificationPreferences(settings.notificationPreferences);
    const profileMeta = parseProfileMeta(settings.notificationPreferences);
    const systemMeta = parseSystemMeta(settings.notificationPreferences);

    const seenSessions = new Set<string>();
    const sessions = securityLogs
      .map((log) => {
        const key = `${log.userAgent || 'unknown'}::${log.ipAddress || 'unknown'}`;

        if (seenSessions.has(key)) {
          return null;
        }

        seenSessions.add(key);

        return {
          id: key,
          device: describeDevice(log.userAgent),
          location: log.ipAddress ? `IP: ${log.ipAddress}` : 'Unknown location',
          time: formatRelativeTime(log.createdAt),
          active: log.action === 'LOGIN',
        };
      })
      .filter((item): item is { id: string; device: string; location: string; time: string; active: boolean } => item !== null);

    return res.status(200).json({
      success: true,
      data: {
        profile: {
          fullName: user.fullName,
          email: user.email,
          phone: user.phone || '',
          role: user.role,
          jobTitle: profileMeta.jobTitle || user.employee?.jobTitle || '',
          bio: profileMeta.bio || '',
        },
        notifications: preferences,
        security: {
          sessions,
        },
        system: {
          officeName: systemMeta.officeName,
          defaultCurrency: settings.defaultCurrency,
          timeZone: settings.timeZone,
          language: settings.language,
        },
      },
    });
  } catch (error: any) {
    console.error('Error fetching settings:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch settings',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

settingsRoutes.put('/profile', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const { fullName, email, phone, jobTitle, bio } = req.body || {};

    if (!fullName || !String(fullName).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Full name is required',
      });
    }

    const [existingUser, settings] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      getOrCreateSettings(userId),
    ]);

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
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

    const root: Record<string, any> = isRecord(settings.notificationPreferences)
      ? { ...(settings.notificationPreferences as Record<string, any>) }
      : {};
    const profileMeta = isRecord(root.profile) ? { ...root.profile } : {};

    profileMeta.jobTitle = String(jobTitle || '').trim();
    profileMeta.bio = String(bio || '').trim();

    root.profile = profileMeta;

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          fullName: String(fullName).trim(),
          phone: String(phone || '').trim() || null,
        },
      }),
      prisma.userSettings.update({
        where: { userId },
        data: {
          notificationPreferences: root,
        },
      }),
    ]);

    await recordSystemEventSafe({
      action: 'DATA_UPDATE',
      resourceType: 'USER',
      resourceId: userId,
      userId,
      description: `Admin profile updated for ${existingUser.email}`,
    });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
    });
  } catch (error: any) {
    console.error('Error updating profile settings:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to update profile settings',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

settingsRoutes.put('/notifications', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const incoming = req.body || {};
    const normalized = { ...DEFAULT_NOTIFICATION_PREFERENCES };

    for (const key of Object.keys(DEFAULT_NOTIFICATION_PREFERENCES) as Array<
      keyof typeof DEFAULT_NOTIFICATION_PREFERENCES
    >) {
      if (typeof incoming[key] === 'boolean') {
        normalized[key] = incoming[key];
      }
    }

    const settings = await getOrCreateSettings(userId);

    const root: Record<string, any> = isRecord(settings.notificationPreferences)
      ? { ...(settings.notificationPreferences as Record<string, any>) }
      : {};

    for (const [key, value] of Object.entries(normalized)) {
      root[key] = value;
    }

    await prisma.userSettings.update({
      where: { userId },
      data: {
        emailNotifications:
          normalized.email_cases || normalized.email_invoices || normalized.email_tasks,
        pushNotifications:
          normalized.push_cases || normalized.push_invoices || normalized.push_tasks,
        smsNotifications: normalized.sms_urgent || normalized.sms_payments,
        notificationPreferences: root,
      },
    });

    await recordSystemEventSafe({
      action: 'CONFIG_CHANGE',
      resourceType: 'SYSTEM',
      userId,
      description: 'Notification preferences updated',
    });

    return res.status(200).json({
      success: true,
      message: 'Notification preferences saved',
      data: normalized,
    });
  } catch (error: any) {
    console.error('Error updating notification settings:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to update notification settings',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

settingsRoutes.put('/security/password', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'currentPassword, newPassword and confirmPassword are required',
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

    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const isCurrentPasswordValid = await verifyPassword(
      String(currentPassword),
      user.password
    );

    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    const nextHashedPassword = await hashPassword(String(newPassword));

    await prisma.user.update({
      where: { id: userId },
      data: { password: nextHashedPassword, lastLogout: new Date() },
    });

    await recordSystemEventSafe({
      action: 'USER_ACCOUNT_CHANGE',
      resourceType: 'USER',
      resourceId: userId,
      userId,
      description: 'Password changed from settings',
    });

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully',
    });
  } catch (error: any) {
    console.error('Error updating password:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to update password',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

settingsRoutes.post('/security/end-session', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const { sessionId } = req.body || {};

    await prisma.user.update({
      where: { id: userId },
      data: {
        lastLogout: new Date(),
      },
    });

    await recordSystemEventSafe({
      action: 'LOGOUT',
      resourceType: 'USER',
      resourceId: userId,
      userId,
      description: sessionId
        ? `Session manually ended from settings: ${String(sessionId)}`
        : 'Session manually ended from settings',
    });

    return res.status(200).json({
      success: true,
      message: 'Session ended',
    });
  } catch (error: any) {
    console.error('Error ending session:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to end session',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

settingsRoutes.put('/system', requireAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const { officeName, defaultCurrency, timeZone, language } = req.body || {};

    const normalizedOfficeName = String(officeName || '').trim();
    const normalizedTimeZone = String(timeZone || '').trim();
    const normalizedCurrency = String(defaultCurrency || '').toUpperCase();
    const normalizedLanguage = String(language || '').toUpperCase();

    if (!normalizedOfficeName) {
      return res.status(400).json({
        success: false,
        message: 'Office name is required',
      });
    }

    if (!normalizedTimeZone || normalizedTimeZone.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Invalid timezone value',
      });
    }

    if (!CURRENCY_VALUES.includes(normalizedCurrency as Currency)) {
      return res.status(400).json({
        success: false,
        message: `defaultCurrency must be one of: ${CURRENCY_VALUES.join(', ')}`,
      });
    }

    if (!LANGUAGE_VALUES.includes(normalizedLanguage as Language)) {
      return res.status(400).json({
        success: false,
        message: `language must be one of: ${LANGUAGE_VALUES.join(', ')}`,
      });
    }

    const settings = await getOrCreateSettings(userId);

    const root: Record<string, any> = isRecord(settings.notificationPreferences)
      ? { ...(settings.notificationPreferences as Record<string, any>) }
      : {};
    const systemMeta = isRecord(root.system) ? { ...root.system } : {};

    systemMeta.officeName = normalizedOfficeName;
    root.system = systemMeta;

    await prisma.userSettings.update({
      where: { userId },
      data: {
        defaultCurrency: normalizedCurrency as Currency,
        timeZone: normalizedTimeZone,
        language: normalizedLanguage as Language,
        notificationPreferences: root,
      },
    });

    await recordSystemEventSafe({
      action: 'CONFIG_CHANGE',
      resourceType: 'SYSTEM',
      userId,
      description: `System settings updated (office: ${normalizedOfficeName})`,
    });

    return res.status(200).json({
      success: true,
      message: 'System settings saved',
    });
  } catch (error: any) {
    console.error('Error updating system settings:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to update system settings',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

settingsRoutes.post('/system/reset-database', requireAdmin, async (req: Request, res: Response) => {
  try {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DANGEROUS_DB_RESET !== 'true') {
      return res.status(403).json({
        success: false,
        message: 'Database reset is disabled in production environments',
      });
    }

    const defaultAdminEmail = String(process.env.ADMIN_EMAIL || '').trim();
    const defaultAdminPassword = String(process.env.ADMIN_PASSWORD || '').trim();
    const defaultAdminName = String(process.env.ADMIN_NAME || 'System Administrator').trim() || 'System Administrator';

    if (!defaultAdminEmail || !defaultAdminPassword) {
      return res.status(400).json({
        success: false,
        message: 'ADMIN_EMAIL and ADMIN_PASSWORD must be set to recreate the default admin after reset.',
      });
    }

    const { confirmationText, secondConfirmationText, confirmIrreversible } = req.body || {};

    if (String(confirmationText || '').trim().toUpperCase() !== 'DELETE') {
      return res.status(400).json({
        success: false,
        message: 'You must type DELETE to confirm this action',
      });
    }

    if (String(secondConfirmationText || '').trim().toUpperCase() !== 'RESET') {
      return res.status(400).json({
        success: false,
        message: 'You must type RESET as the second confirmation',
      });
    }

    if (confirmIrreversible !== true) {
      return res.status(400).json({
        success: false,
        message: 'You must acknowledge this action is irreversible',
      });
    }

    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename <> '_prisma_migrations'
    `;

    const safeTableNames = tables
      .map((row) => row.tablename)
      .filter((name) => /^[A-Za-z0-9_]+$/.test(name));

    if (safeTableNames.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Database is already empty',
      });
    }

    const quotedTables = safeTableNames.map((name) => `"${name}"`).join(', ');

    const adminUser = await withAuditDisabled(async () => {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${quotedTables} RESTART IDENTITY CASCADE;`);

      const hashedPassword = await hashPassword(defaultAdminPassword);
      const newAdmin = await prisma.user.create({
        data: {
          email: defaultAdminEmail,
          password: hashedPassword,
          fullName: defaultAdminName,
          role: 'ADMIN',
          isActive: true,
        },
      });

      await prisma.userSettings.create({
        data: {
          userId: newAdmin.id,
        },
      });

      return newAdmin;
    });

    const emailSent = await sendCredentialsEmail(
      adminUser.email,
      adminUser.fullName,
      defaultAdminPassword,
      'ADMIN'
    );

    return res.status(200).json({
      success: true,
      message:
        'Database reset completed. Default admin account re-created.' +
        (emailSent ? ' Credentials sent via email.' : ''),
      data: {
        defaultAdminEmail: adminUser.email,
        emailSent,
      },
    });
  } catch (error: any) {
    console.error('Error resetting database:', error);

    return res.status(500).json({
      success: false,
      message: 'Failed to reset database',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});
