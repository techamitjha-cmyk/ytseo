# YT Stream Studio

Next.js + Node.js (`yt-dlp` + `ffmpeg`) + PostgreSQL application to paste a YouTube video URL and broadcast it live via RTMP (YouTube Live or custom RTMP).

## Structure
- `web/` — Next.js App Router dashboard, Prisma ORM, and REST APIs
- `worker/` — Standalone Node.js streaming worker (`yt-dlp` + `ffmpeg`)
- `ecosystem.config.cjs` — PM2 process config for running both services on Hostinger VPS
- `HOSTINGER_DEPLOY.md` — Step-by-step Hostinger Ubuntu VPS deployment guide (without Docker)

## Local Development

1. **Prerequisites**
   - Node.js 20+
   - PostgreSQL running locally
   - `ffmpeg` and `yt-dlp` installed on `PATH`

2. **Database & Env**
   - Local development uses an isolated PostgreSQL cluster in `.pgdata/` on port `5433` (password `localhost123`) so your main PostgreSQL service on port `5432` is untouched.
   - `npm run dev` in `web/` or `worker/` starts this DB automatically if it is not running (`scripts/ensure-local-db.mjs`). It is not a Windows service, so it stops on every reboot.
   - Start/stop the isolated DB manually with `.\start-local-db.ps1` / `.\stop-local-db.ps1`.
   - `web/.env` and `worker/.env` are already configured for port `5433` (for Hostinger VPS, use port `5432` per `HOSTINGER_DEPLOY.md`).

3. **Install & Migrate**
   ```bash
   cd web && npm install && npx prisma db push
   cd ../worker && npm install
   ```

4. **Run Both Services**
   - Terminal 1: `cd worker && npm run dev`
   - Terminal 2: `cd web && npm run dev`
   - Open `http://localhost:3005`
