# LendLoop

> *Borrow what you need. Lend what you don't.*

A neighborhood tool-lending board built with **Next.js (App Router)**, **TypeScript**, **Clerk**, **Convex**, and **n8n**.

---

## Architecture

```
Next.js (App Router + Clerk Auth)
   │
   ├── Public `/` ──▶ Convex `listPublicAvailableTools` (name + category only, no PII)
   │
   └── Protected `/dashboard` ──▶ Convex Queries & Mutations (server-side RBAC)
                                     │
                                     ├──▶ `emitRequestWebhook` (HMAC-SHA256 signed) ──▶ n8n Request Notification
                                     │
                                     └──◀ `/api/overdue-loans` & `/api/reminder-status` (HMAC + idempotent) ◀── n8n Daily Reminder
```

---

## Local Setup

### 1. Prerequisites
- Node.js 20+ and npm
- Docker & Docker Compose (for local n8n)
- Clerk account & Convex project

### 2. Environment Variables
Copy `.env.example` to `.env.local` (and `.env` for Docker Compose):

```bash
cp .env.example .env.local
```

Configure:
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`
- `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT`, `CONVEX_SITE_URL`
- `N8N_WEBHOOK_SECRET` (generate with `openssl rand -hex 32`; set the same secret in Convex env vars and `.env`)
- `N8N_REQUEST_WEBHOOK_URL` (e.g. `http://localhost:5678/webhook/lendloop-request-event` or a tunnel URL if Convex Cloud calls local n8n)

### 3. Install & Run App + Convex
```bash
npm install
npx convex dev
npm run dev
```

### 4. Start n8n Locally & Import Workflows
```bash
docker compose up -d
```
Open `http://localhost:5678`, sign in with `N8N_BASIC_AUTH_USER` / `N8N_BASIC_AUTH_PASSWORD`, and import the 3 workflows in `n8n/`:
1. `n8n/error-handler.workflow.json`
2. `n8n/request-notification.workflow.json`
3. `n8n/overdue-reminders.workflow.json`

Activate all 3 workflows.

---

## Security & Data-Minimization Decisions

1. **Server-Side RBAC in Convex (`convex/lib/auth.ts`, `tools.ts`, `loans.ts`, `users.ts`):**
   - Every authenticated query/mutation verifies `ctx.auth.getUserIdentity()` and resolves the user from `users.by_clerk_id`.
   - `user` role can only edit/delete their own tools and act only on loans where they are the owner or borrower.
   - `admin` role is enforced inside Convex (`requireAdmin`), never just in the UI, and `syncCurrentUser` never accepts a `role` argument from the client.
2. **Data Minimization:**
   - The public `listPublicAvailableTools` query returns **only** `{ _id, name, category }` — zero owner names, emails, or descriptions.
   - Outbound n8n webhook payloads include only the recipient name/email, tool name, dates, and status needed to deliver the notification.
3. **Bidirectional Webhook & HTTP Security (`convex/lib/hmac.ts`):**
   - Both Convex → n8n and n8n → Convex HTTP calls are signed with `HMAC-SHA256` over `${timestamp}.${rawBody}` using `X-LendLoop-Signature` and `X-LendLoop-Timestamp`.
   - Timestamps older than 5 minutes are rejected to prevent replay attacks, and signatures are compared in constant time.
   - Secrets live exclusively in environment variables, never in source code or exported workflow JSONs.
4. **Idempotency & Error Visibility:**
   - Reminder write-backs (`POST /api/reminder-status`) use `idempotencyKey = overdue-${loanId}-${YYYY-MM-DD}` indexed in `automationLogs`, ensuring n8n retries never create duplicate logs or reminders.
   - HTTP/notification nodes have `retryOnFail` enabled and route unhandled failures to `LendLoop - Error Handler`.

---

## What I Would Change for Production

1. **Real Transactional Email / Push Provider + Dead-Letter Queue:** Replace console-logged notification stubs with Resend/Postmark (or Slack/SMS) and persist failed webhook deliveries to a dead-letter queue for replay.
2. **Clerk Webhook Sync & Admin Provisioning:** Sync user updates/deletions via Svix-verified Clerk webhooks and manage `admin` role assignment via Clerk organization roles/custom claims rather than manual DB patching.
3. **Network & Secret Hardening:** Run n8n behind HTTPS/TLS with a reverse proxy, store secrets in AWS Secrets Manager / Doppler, rotate `N8N_WEBHOOK_SECRET` periodically, and add rate limiting on public/HTTP endpoints.
4. **Observability:** Ship structured logs and metrics to Sentry / Datadog and alert on `automationLogs` failures or n8n error executions.
