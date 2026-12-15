import { spawn } from 'child_process';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCHEMA_PATH = path.join(PROJECT_ROOT, 'backend', 'prisma', 'schema.prisma');

/**
 * Applies pending Prisma migrations when RUN_MIGRATIONS=true. Runs AFTER the server
 * is listening (hosts such as Hostinger require listen() within seconds of start).
 * Uses the current Node binary directly, because `node` may not be on PATH in the
 * host's process runner. Never throws: returns true only when migrations succeeded.
 */
export function runMigrations(): Promise<boolean> {
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.RUN_MIGRATIONS !== 'true' || !databaseUrl) return Promise.resolve(false);

  let prismaCli: string;
  try {
    prismaCli = require.resolve('prisma/build/index.js');
  } catch {
    console.warn('[migrate] prisma CLI is not installed; skipping migrations.');
    return Promise.resolve(false);
  }

  // Migrations need a direct (non-pooled) connection; for Neon that is the same host
  // without "-pooler". DIRECT_DATABASE_URL overrides when set.
  const directUrl = process.env.DIRECT_DATABASE_URL || databaseUrl.replace('-pooler.', '.');

  console.log('[migrate] Applying database migrations...');
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema', SCHEMA_PATH], {
      cwd: PROJECT_ROOT,
      env: { ...process.env, DATABASE_URL: directUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const log = (chunk: Buffer) => {
      for (const line of chunk.toString().split('\n')) {
        if (line.trim()) console.log(`[migrate] ${line}`);
      }
    };
    child.stdout.on('data', log);
    child.stderr.on('data', log);
    const timer = setTimeout(() => {
      console.error('[migrate] Timed out after 180s; stopping.');
      child.kill('SIGKILL');
    }, 180_000);
    child.on('error', (error) => {
      clearTimeout(timer);
      console.error('[migrate] Could not run prisma:', error.message);
      resolve(false);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) console.log('[migrate] Database is up to date.');
      else console.error(`[migrate] prisma migrate deploy exited with code ${code}.`);
      resolve(code === 0);
    });
  });
}
