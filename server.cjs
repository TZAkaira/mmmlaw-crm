// Production entry point. CommonJS on purpose: some hosts' Node runners (Passenger /
// LiteSpeed lsnode on Hostinger) load the startup file with require().
// It optionally applies database migrations, then runs the TypeScript backend through
// tsx. The backend also serves the built frontend from ./dist, so one process = the app.
const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

process.env.NODE_ENV = process.env.NODE_ENV || 'production';

if (process.env.RUN_MIGRATIONS === 'true' && process.env.DATABASE_URL) {
  // Migrations need a direct (non-pooled) connection; for Neon that is the same
  // host without "-pooler". DIRECT_DATABASE_URL overrides when set.
  const directUrl =
    process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL.replace('-pooler.', '.');
  const prismaBin = path.join(__dirname, 'node_modules', '.bin', 'prisma');
  if (existsSync(prismaBin)) {
    console.log('[startup] Applying database migrations (prisma migrate deploy)...');
    const result = spawnSync(prismaBin, ['migrate', 'deploy'], {
      cwd: __dirname,
      env: { ...process.env, DATABASE_URL: directUrl },
      stdio: 'inherit',
      timeout: 180000,
    });
    if (result.status !== 0) {
      console.error('[startup] Migrations failed or timed out; starting the app anyway.');
    }
  } else {
    console.warn('[startup] prisma CLI not found; skipping migrations.');
  }
}

const { register } = require('tsx/esm/api');
register();

import(pathToFileURL(path.join(__dirname, 'backend', 'index.ts')).href).catch((error) => {
  console.error('[startup] Failed to start the server:', error);
  process.exit(1);
});
