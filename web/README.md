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

## Included foundation

- Responsive marketing entry and interactive workspace shell
- Next.js App Router and server API routes
- PostgreSQL schema for accounts, workspaces, media sources, libraries,
  watch progress, subscriptions and audit events
- Dockerfile and root Docker Compose configuration
- TypeScript check and production build workflow

Authentication, provider-specific media integrations and billing are not claimed
as complete. They must be implemented and tested before the platform is exposed
to real user data or paid subscriptions. Provider secrets must never be committed
to Git; configure them as deployment environment variables.
