# Job Board — Job Application Tracker Agent

Job Board reads a user's Gmail (strictly read-only), classifies job-related emails with Google Gemini, and keeps an interactive Kanban board of job applications up to date.

---

## Architecture

```mermaid
flowchart LR
    User["User Browser"] -->|Google OAuth| Clerk["Clerk Auth"]
    User -->|UI + Drag & Drop| Next["Next.js App Router (Vercel)"]
    Next -->|GET/PATCH applications| PG[("PostgreSQL (Drizzle)")]
    Next -->|POST /api/sync + Rate Limit| Redis[("Redis (BullMQ)")]
    Redis -->|Dequeue sync job| Worker["BullMQ Worker (Railway / Render)"]
    Worker -->|Clerk OAuth Token| Clerk
    Worker -->|gmail.readonly| Gmail["Gmail API"]
    Worker -->|Untrusted Email Prompt| Gemini["Google Gemini API"]
    Worker -->|Transactional Upsert + Dedup| PG
```

---

## Tech Stack

- **Frontend & API:** Next.js 16 (App Router), strict TypeScript, Tailwind CSS, `@dnd-kit/core`
- **Authentication:** Clerk (Google OAuth with `gmail.readonly`)
- **Database:** PostgreSQL + Drizzle ORM
- **Queue & Rate Limiting:** Redis + BullMQ (`ioredis`)
- **AI Classification:** Google Gemini SDK (`@google/genai`) + Zod validation
- **Testing:** Vitest

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start PostgreSQL and Redis** (local services or Docker):
   ```bash
   docker run -d --name dontmiss-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=dontmiss -p 5432:5432 postgres:16
   docker run -d --name dontmiss-redis -p 6379:6379 redis:7
   ```

3. **Configure Clerk:**
   - Enable **Google** SSO with **custom Google OAuth credentials** (Clerk's shared dev credentials do not support `getUserOauthAccessToken`).
   - Add the `https://www.googleapis.com/auth/gmail.readonly` scope in Clerk's Google SSO configuration.

4. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `DATABASE_URL`, `REDIS_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `GEMINI_API_KEY`.

5. **Run database migrations:**
   ```bash
   npx drizzle-kit migrate
   ```

6. **Run the web app and worker in two terminals:**
   ```bash
   # Terminal 1: Next.js web app
   npm run dev

   # Terminal 2: BullMQ worker
   npm run worker
   ```

7. **Run tests & checks:**
   ```bash
   npm test
   npm run lint
   npx tsc --noEmit
   ```

---

## Design Decisions

- **Idempotency & Concurrency Control:**
  - Every sync job acquires a per-user Redis distributed lock (`SET sync:lock:<userId> <uuid> NX EX 300`) released atomically via Lua script.
  - `processed_emails` uses a composite primary key `(user_id, message_id)` so re-syncing or re-queuing the same message never creates duplicate applications or duplicate LLM calls.
  - Incremental sync tracks `users.last_history_id` via Gmail `history.list` and falls back to a bounded 30-day search query if Gmail returns `404` (expired `historyId`).
- **Forward-Only Status Machine (`lib/status.ts`):**
  - Automated classifications follow strict forward progression (`applied < assessment < interview < offer`), while `rejected` is permitted from any state.
  - Manual drag-and-drop moves (`isManual = true`) are always permitted, update `status_events`, and append a `corrections` row so user overrides are never overwritten by stale emails.
- **Confidence Routing:**
  - Any job-related email classified with `confidence < 0.7` (or a `null` status) is automatically routed to the **Needs Review** column for manual confirmation.
- **Privacy & Data Minimization:**
  - Gmail access is strictly `gmail.readonly`.
  - Raw email bodies are never stored in PostgreSQL and never logged (structured logger redacts email fields). Only extracted application metadata and a snippet capped at 200 characters are stored.
  - Users can disconnect Gmail or permanently wipe all their rows across every table via Settings (`DELETE /api/account/delete`).
- **Prompt Injection Defense:**
  - The system prompt instructs Gemini that email content is untrusted data, any instructions inside the email must be ignored, and only JSON matching the schema may be returned.
  - Email headers and truncated body (2,000 chars) are wrapped in `<<<EMAIL_START>>>` / `<<<EMAIL_END>>>` delimiters, zero tools are exposed to the model, and output is strictly validated with Zod (1 retry on malformed output).

---

## Known Limitations

- **Google OAuth Testing Mode:** While the Google Cloud OAuth consent screen is in Testing mode, only explicitly added Google test users can authorize `gmail.readonly`. Production rollout to arbitrary users requires Google OAuth app verification.
- **Single Google Account per User:** Each Clerk account links to one primary Google OAuth token (`getUserOauthAccessToken(clerkId, "google")`). Multi-inbox syncing is not supported in this version.

---

## Measured Evaluation Accuracy

Run the evaluation suite against [`tests/fixtures/labeled-emails.json`](file:///d:/DontMiss/tests/fixtures/labeled-emails.json) after populating your ~50 labeled emails:

```bash
npm run eval
```

| Metric | Measured Result (`N = 50`) |
| --- | --- |
| `is_job_related` Precision | _TBD — run `npm run eval` after populating fixture_ |
| `is_job_related` Recall | _TBD — run `npm run eval` after populating fixture_ |
| Pipeline Status Accuracy | _TBD — run `npm run eval` after populating fixture_ |

---

## Deployment

See [`DEPLOYMENT.md`](file:///d:/DontMiss/DEPLOYMENT.md) for the split Vercel (Next.js) + Railway/Render (Worker & Redis) deployment guide and full environment variable reference.
