# NMCTV Web

The primary NMCTV product is a web-first SaaS application built with Next.js,
React and TypeScript. Source code, API routes, PostgreSQL schema and deployment
configuration live in this repository.

## Local development

Requirements: Node.js 26 LTS, npm and Docker Compose.

1. Copy the root environment template: `cp .env.example .env`.
2. Change the local PostgreSQL password in `.env`.
3. Generate an encryption key and put it in `NMCTV_SECRETS_KEY`:
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
4. Start the database and web application: `docker compose up --build`.

Open http://localhost:3000.

For frontend-only development:

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

The `/api/health` route checks the web process. The `/api/ready` route also checks
the PostgreSQL connection and returns HTTP 503 when the database is not ready.

Database migrations are versioned in `database/migrations` and are applied
automatically before the Docker web process starts. For local development, run
`npm run db:migrate` after setting `DATABASE_URL` in your shell.

## Media sources

The workspace can save M3U and Xtream provider details. Sensitive connection
values are encrypted with AES-256-GCM using `NMCTV_SECRETS_KEY`; the key must
be a base64-encoded 32-byte value and must be kept outside Git and PostgreSQL.
Losing the key makes stored provider credentials unrecoverable. Use a unique
key per deployment and include it in your secure backup and rotation plan.

Saving a source does not yet test the provider or import channel/catalogue
data. Any future server-side provider adapter must validate DNS resolution and
all destination IPs at connection time to prevent requests to private/internal
networks and DNS-rebinding targets.

## Included foundation

- Responsive marketing entry, account registration and protected workspace
- Hashed password storage, HTTP-only database-backed sessions and auth throttling
- M3U and Xtream source management with encrypted credentials
- Workspace-scoped source API, enable/pause and delete operations
- PostgreSQL schema, checksum-tracked migrations and Docker Compose
- TypeScript check, PostgreSQL migration check, production build and auth smoke tests

Email verification, password recovery, MFA, OAuth, provider connection tests,
channel/catalogue synchronisation, playback and billing are not yet implemented.
Do not expose the current account system as a production-ready public signup
service until email verification, recovery, monitoring and deployment-specific
abuse protection are added. Provider secrets must never be committed to Git.
