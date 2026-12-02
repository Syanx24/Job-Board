# Deployment Guide (Split Architecture)

Job Board splits the web frontend/API and the long-running BullMQ worker across two services so serverless request timeouts never interrupt email syncing:

- **Web App + API Routes:** Deployed on **Vercel** (`npm run build` / `npm start`)
- **Background Worker + Redis:** Deployed on **Railway** or **Render** (`npm run start:worker` via [`Dockerfile.worker`](file:///d:/DontMiss/Dockerfile.worker))
- **PostgreSQL:** Hosted on **Neon**, **Supabase**, or **Railway Postgres**

---

## 1. Web App on Vercel

1. Import the repository into Vercel.
2. Set the Framework Preset to **Next.js**.
3. Configure all required environment variables in Vercel Project Settings (see table below).
4. Set Clerk's production redirect URLs and custom Google OAuth credentials (including the `https://www.googleapis.com/auth/gmail.readonly` scope).
5. After deployment, verify `/api/health` returns `200 OK` with `{ "status": "ok", "db": "ok", "redis": "ok" }`.

---

## 2. Worker + Redis on Railway or Render

### Option A: Railway
1. Create a Railway project and add a **Redis** service.
2. Add a service from the same repository using [`Dockerfile.worker`](file:///d:/DontMiss/Dockerfile.worker) (or set Start Command to `npm run start:worker`).
3. Share the `REDIS_URL` reference variable and set the remaining environment variables.

### Option B: Render
1. Create a **Key Value / Redis** instance on Render.
2. Create a **Background Worker** connected to the repository:
   - **Environment:** Docker (`Dockerfile.worker`) or Node (`npm ci && npm run start:worker`)
   - **Start Command:** `npm run start:worker`
3. Add all required environment variables.

---

## 3. Environment Variables Reference

| Variable | Required By | Description |
| --- | --- | --- |
| `NODE_ENV` | Web + Worker | `production` in deployed environments |
| `DATABASE_URL` | Web + Worker | PostgreSQL connection string (`postgresql://...`) |
| `REDIS_URL` | Web + Worker | Redis connection string (`redis://...` or `rediss://...`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Web | Clerk publishable key (`pk_live_...` / `pk_test_...`) |
| `CLERK_SECRET_KEY` | Web + Worker | Clerk secret key (`sk_live_...` / `sk_test_...`) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Web | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Web | `/sign-up` |
| `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL` | Web | `/board` |
| `NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL` | Web | `/board` |
| `GEMINI_API_KEY` | Worker (+ Eval) | Google Gemini API key (`AIza...`) |
| `GEMINI_MODEL` | Worker (+ Eval) | Gemini model ID (default: `gemini-3.5-flash-lite`) |
