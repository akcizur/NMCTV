# NMCTV Web

The primary NMCTV product is a web-first SaaS application built with Next.js,
React and TypeScript. Source code, API routes, PostgreSQL schema and deployment
configuration live in this repository.

## Local development

Requirements: Node.js 26 LTS, npm and Docker Compose.

1. Copy the root environment template: `cp .env.example .env`.
2. Change the local PostgreSQL password in `.env`.
3. Start the database and web application: `docker compose up --build`.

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

## Included foundation

- Responsive marketing entry, account registration and sign-in, and protected workspace shell
- Hashed password storage, HTTP-only database-backed sessions and database-backed auth throttling
- Next.js App Router and server API routes
- PostgreSQL schema for accounts, workspaces, media sources, libraries,
  watch progress, subscriptions and audit events
- Dockerfile and root Docker Compose configuration
- TypeScript check, PostgreSQL migration check and production build workflow

Email/password registration and sign-in plus server-side session checks are implemented.
Email verification, password recovery, MFA, OAuth, provider-specific media integrations
and billing are not yet implemented. Do not treat the current auth layer as production-
ready until verification, recovery and deployment-specific abuse protection are added.
Provider secrets must never be committed to Git; configure them as deployment environment
variables.
