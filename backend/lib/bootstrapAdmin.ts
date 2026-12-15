import { prisma } from './prisma';
import { hashPassword, isValidEmail, validatePasswordStrength } from './auth';
import { withAuditDisabled } from './requestContext';

/**
 * Creates the first ADMIN account when the database has none.
 *
 * Public signup only creates CLIENT accounts and /api/auth/create-admin needs an
 * existing admin, so a fresh database would otherwise have no way in. Reads
 * ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_NAME from the environment. Does nothing
 * when an admin already exists, so it is safe to run on every start.
 */
export async function ensureInitialAdmin(): Promise<void> {
  const existingAdmins = await prisma.user.count({ where: { role: 'ADMIN', deletedAt: null } });
  if (existingAdmins > 0) return;

  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '').trim();
  const fullName = String(process.env.ADMIN_NAME || 'System Administrator').trim() || 'System Administrator';

  if (!email || !password) {
    console.warn(
      '[bootstrap] No ADMIN account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart to create one.'
    );
    return;
  }
  if (!isValidEmail(email)) {
    console.warn('[bootstrap] ADMIN_EMAIL is not a valid email address; no admin created.');
    return;
  }
  const strength = validatePasswordStrength(password);
  if (!strength.isValid) {
    console.warn(`[bootstrap] ADMIN_PASSWORD is too weak (${strength.message}); no admin created.`);
    return;
  }

  const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (taken) {
    console.warn(`[bootstrap] ${email} already exists with another role; no admin created.`);
    return;
  }

  await withAuditDisabled(async () => {
    const admin = await prisma.user.create({
      data: { email, password: await hashPassword(password), fullName, role: 'ADMIN', isActive: true },
    });
    await prisma.userSettings.create({ data: { userId: admin.id } });
  });
  console.log(`[bootstrap] Created initial admin account ${email}`);
}
