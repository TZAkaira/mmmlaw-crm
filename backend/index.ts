// Load environment variables BEFORE any other module reads process.env
// (ES module imports run before the body of this file).
import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

import { randomUUID } from 'crypto';
import { authRoutes, authMiddleware, adminMiddleware } from './routes/authRoutes';
import { managerRoutes } from './routes/managerRoutes';
import { employeeRoutes } from './routes/employeeRoutes';
import { caseRoutes } from './routes/caseRoutes';
import {
  adminCaseRoutes,
  employeeCaseRoutes,
  managerCaseRoutes,
} from './routes/roleCaseRoutes';
import { taskRoutes } from './routes/taskRoutes';
import { attendanceRoutes } from './routes/attendanceRoutes';
import { notificationRoutes, systemLogsRoutes } from './routes/notificationRoutes';
import { intakeRoutes } from './routes/intakeRoutes';
import { settingsRoutes } from './routes/settingsRoutes';
import { adminDashboardRoutes } from './routes/adminDashboardRoutes';
import { invoiceRoutes } from './routes/invoiceRoutes';
import { paymentRoutes } from './routes/paymentRoutes';
import { documentRoutes } from './routes/documentRoutes';
import { documentLabelRoutes } from './routes/documentLabelRoutes';
import { documentRequestRoutes } from './routes/documentRequestRoutes';
import { poaRoutes } from './routes/poaRoutes';
import { calendarRoutes } from './routes/calendarRoutes';
import { startIntakeEscalationCron } from './cron/intakeEscalation';
import { startCalendarReminderCron } from './cron/calendarReminders';
import { prisma } from './lib/prisma';
import { runWithRequestContext } from './lib/requestContext';
import { ensureInitialAdmin } from './lib/bootstrapAdmin';
import { runMigrations } from './lib/migrate';

const app = express();
// Behind Hostinger's / any reverse proxy: trust the first hop so req.ip and the
// login rate limiter see the real client IP instead of the proxy's.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

const normalizeOrigin = (origin: string) => origin.trim().replace(/\/+$/, '');
const configuredOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => normalizeOrigin(origin))
  .filter(Boolean);
const isProduction = process.env.NODE_ENV === 'production';

// ============================================================================
// Middleware Setup
// ============================================================================

// Security headers (P3). CSP is disabled here because the SPA is served separately
// (Vite/host) — enabling it would need a SPA-specific policy; nosniff / frameguard /
// HSTS / referrer-policy etc. still apply and protect the API responses.
app.use(helmet({ contentSecurityPolicy: false }));

// CORS - Allow frontend to connect
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests and same-origin server calls.
      if (!origin) {
        return callback(null, true);
      }

      const normalizedRequestOrigin = normalizeOrigin(origin);

      if (configuredOrigins.length === 0) {
        // Keep local/dev experience simple when CORS_ORIGIN is not set.
        if (!isProduction) {
          return callback(null, true);
        }

        console.warn(
          `CORS blocked origin (set CORS_ORIGIN to allow): ${normalizedRequestOrigin}`
        );
        return callback(new Error('CORS origin not allowed'));
      }

      if (configuredOrigins.includes(normalizedRequestOrigin)) {
        return callback(null, true);
      }

      console.warn(`CORS blocked origin: ${normalizedRequestOrigin}`);
      return callback(new Error('CORS origin not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body Parser - Parse JSON requests
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Brute-force protection on login (P3). Keyed by IP + email and only counts FAILED
// attempts (skipSuccessfulRequests), so legitimate multi-user logins are never throttled
// while password-guessing against an account trips a 429.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip || '')}:${String(req.body?.email || '').toLowerCase()}`,
  handler: (_req, res) =>
    res.status(429).json({ success: false, message: 'Too many login attempts. Please try again in a few minutes.' }),
});
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/admin-login', loginLimiter);

// Request context middleware (request ID + trace metadata)
app.use((req: Request, res: Response, next: NextFunction) => {
  const requestId = randomUUID();
  const forwardedFor = req.headers['x-forwarded-for'];
  const ipAddress =
    typeof forwardedFor === 'string'
      ? forwardedFor.split(',')[0].trim()
      : Array.isArray(forwardedFor) && forwardedFor.length > 0
        ? forwardedFor[0]
        : req.socket.remoteAddress || null;

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  runWithRequestContext(
    {
      requestId,
      method: req.method,
      path: req.originalUrl || req.path,
      startedAt: Date.now(),
      ipAddress,
      userAgent: req.headers['user-agent'] || null,
      userId: null,
      userEmail: null,
      userRole: null,
      auditDisabled: false,
    },
    () => next()
  );
});

// Request logging middleware. Request bodies are never logged: they carry passwords,
// OTPs and client data (login, signup, password reset, create-admin, intake forms).
app.use((req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api/')) return next();
  const timestamp = new Date().toISOString();
  const requestId = req.requestId || 'unknown-request';
  console.log(`[${timestamp}] [${requestId}] ${req.method} ${req.path}`);
  next();
});

// ============================================================================
// Routes
// ============================================================================

const employeeOnlyMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
    });
  }

  if (req.user.role !== 'EMPLOYEE') {
    return res.status(403).json({
      success: false,
      message: 'Employee access required',
    });
  }

  next();
};

app.use('/api/auth', authRoutes);
app.use('/api/managers', managerRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/cases', caseRoutes);
app.use('/api/admin/cases', adminCaseRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/manager/cases', managerCaseRoutes);
app.use('/api/employee/cases', employeeCaseRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/employee/tasks', authMiddleware, employeeOnlyMiddleware, taskRoutes);
// Attendance Management is a DEFERRED module (P2 found ATT-1/ATT-2 broken-access-control
// on these unguarded routes). Unmounted until the module is (re)built with proper role/owner
// scoping — the route file is retained for that future work. See qa/report.md.
// app.use('/api/attendance', attendanceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/system-logs', systemLogsRoutes);
app.use('/api/intakes', intakeRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/document-labels', documentLabelRoutes);
app.use('/api/document-requests', documentRequestRoutes);
app.use('/api/poa', poaRoutes);
app.use('/api/calendar-events', calendarRoutes);

// ============================================================================
// Routes - Health Check
// ============================================================================

app.get('/api/health', (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

// ============================================================================
// Routes - Test (Development only)
// ============================================================================

if (process.env.NODE_ENV === 'development') {
  app.get('/api/test/admin-only', authMiddleware, adminMiddleware, (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'Admin access granted',
      user: req.user,
    });
  });

  app.get('/api/test/auth-required', authMiddleware, (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'Authentication verified',
      user: req.user,
    });
  });
}

// ============================================================================
// Error Handling Middleware
// ============================================================================

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', err);

  res.status(500).json({
    success: false,
    message: 'Internal server error',
    requestId: req.requestId,
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// ============================================================================
// Frontend (built SPA) — served from the same origin as the API in production
// ============================================================================

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, '../dist');
const FRONTEND_INDEX = path.join(FRONTEND_DIST, 'index.html');

if (fs.existsSync(FRONTEND_INDEX)) {
  // Hashed build assets can be cached for a long time; index.html must not be.
  app.use(
    '/assets',
    express.static(path.join(FRONTEND_DIST, 'assets'), { maxAge: '365d', immutable: true })
  );
  app.use(express.static(FRONTEND_DIST, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api(?:\/|$)).*/, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(FRONTEND_INDEX);
  });
  console.log(`Serving frontend from ${FRONTEND_DIST}`);
}

// ============================================================================
// 404 Handler
// ============================================================================

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`,
    requestId: req.requestId,
  });
});

// ============================================================================
// Database Connection Check
// ============================================================================

// Serverless Postgres (Neon) may take a few seconds to wake up, so retry a few times.
async function checkDatabaseConnection(attempts = 6, delayMs = 3000) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      console.log('Database connection successful');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message.split('\n').filter(Boolean).pop() : String(error);
      console.error(`Database connection failed (attempt ${attempt}/${attempts}): ${message}`);
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return false;
}

// ============================================================================
// Server Startup
// ============================================================================

async function startServer() {
  // Listen first: process managers (Hostinger/Passenger) expect listen() within seconds.
  // Database work happens afterwards; API routes report errors until the DB is ready.
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  try {
    const dbConnected = await checkDatabaseConnection();
    if (!dbConnected) {
      console.error('Database unreachable; the API will return errors until it is available.');
      return;
    }

    // Apply pending migrations (RUN_MIGRATIONS=true), then make sure an admin exists.
    await runMigrations();
    await ensureInitialAdmin().catch((error) =>
      console.error('[bootstrap] Could not check or create the initial admin:', error?.message || error)
    );

    // Start cron jobs
    startIntakeEscalationCron();
    // Single scheduled-reminder engine: scans CalendarEvent.reminderAt (Epic 5).
    // Replaces the old systemNotifications source-scanner.
    startCalendarReminderCron();
  } catch (error) {
    console.error('Startup tasks failed:', error);
  }
}

startServer();

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down server...');
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export default app;
