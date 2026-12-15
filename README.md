# MMM Legal Group – CRM

Law-firm CRM: React + Vite frontend, Express 5 + Prisma backend, PostgreSQL (Neon).
Roles: Admin, Manager, Employee, Client. Arabic (Saudi) and English, with a switch on every screen.

## Run locally
```bash
npm install
cp .env.example .env        # fill in DATABASE_URL and JWT_SECRET
npm run prisma:migrate
npm run dev:all             # API on :3000, Vite dev server on :5173
```

## Production (one Node.js process)
```bash
npm install
npm run build               # prisma generate + vite build → dist/
npm start                   # node server.mjs: migrations (if RUN_MIGRATIONS=true), API + built frontend
```
- Entry file: `server.mjs`. The backend serves the API under `/api` and the built app from `dist/`.
- First admin: created on start from `ADMIN_EMAIL` / `ADMIN_PASSWORD` when no admin exists.
- Uploaded documents are stored in `UPLOADS_DIR` (keep it outside the app folder).

## Language
- UI text: `src/shared/copy/` (`en*.ts`, `ar*.ts`); short one-off strings use `tr('English', 'عربي')`.
- Server messages are translated on the client: `src/shared/copy/serverMessages.ts`.
- Dates in Arabic show Gregorian (Arabic month names) plus the Hijri (Umm al-Qura) date: `src/shared/lib/locale.ts`.
