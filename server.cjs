// Production entry point. CommonJS on purpose: some hosts' Node runners (Passenger /
// LiteSpeed lsnode on Hostinger) load the startup file with require().
// Runs the TypeScript backend through tsx. The backend starts listening immediately,
// then applies migrations (RUN_MIGRATIONS=true) and serves the built frontend from ./dist.
const path = require('node:path');
const { pathToFileURL } = require('node:url');

process.env.NODE_ENV = process.env.NODE_ENV || 'production';

const { register } = require('tsx/esm/api');
register();

import(pathToFileURL(path.join(__dirname, 'backend', 'index.ts')).href).catch((error) => {
  console.error('[startup] Failed to start the server:', error);
  process.exit(1);
});
