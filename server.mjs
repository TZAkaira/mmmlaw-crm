// Production entry point (JavaScript, for hosts that start a .js/.mjs file).
// Optionally applies database migrations, then runs the TypeScript backend through tsx.
// The backend also serves the built frontend from ./dist, so one process = the whole app.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'tsx/esm/api';

const root = path.dirname(fileURLToPath(import.meta.url));
process.env.NODE_ENV = process.env.NODE_ENV || 'production';

if (process.env.RUN_MIGRATIONS === 'true' && process.env.DATABASE_URL) {
  // Migrations need a direct (non-pooled) connection; for Neon that is the same
  // host without "-pooler". DIRECT_DATABASE_URL overrides when set.
  const directUrl =
    process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL.replace('-pooler.', '.');
  const prismaBin = path.join(root, 'node_modules', '.bin', 'prisma');
  if (existsSync(prismaBin)) {
    console.log('[startup] Applying database migrations (prisma migrate deploy)...');
    const result = spawnSync(prismaBin, ['migrate', 'deploy'], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: directUrl },
      stdio: 'inherit',
      timeout: 180_000,
    });
    if (result.status !== 0) {
      console.error('[startup] Migrations failed or timed out; starting the app anyway.');
    }
  } else {
    console.warn('[startup] prisma CLI not found; skipping migrations.');
  }
}

register();
await import('./backend/index.ts');
