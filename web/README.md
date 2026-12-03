# Czumio Web

The primary Czumio product is a web-first SaaS application built with Next.js,
React and TypeScript. Source code, API routes, PostgreSQL schema and deployment
configuration live in this repository.

## Local development

Requirements: Node.js 26 LTS, npm and Docker Compose.

1. Copy the root environment template: `cp .env.example .env`.
2. Change the local PostgreSQL password in `.env`.
3. Generate an encryption key and put it in `Czumio_SECRETS_KEY`:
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

## Media sources and channel sync

The workspace supports M3U playlists and Xtream live channel lists. A source
can be saved, enabled/paused, synchronised and removed. Sync imports up to
5,000 channel records per source. Imported stream addresses remain encrypted
with AES-256-GCM; API responses expose channel metadata only.

Provider requests use direct HTTP(S) connections pinned to DNS-resolved public
IP addresses. Private, loopback, link-local, reserved and documentation
addresses are rejected. Redirects are revalidated and limited, provider ports
are allow-listed, requests time out and response sizes are capped. This is
intended to reduce SSRF and DNS-rebinding risk; it is not a substitute for
network-level egress controls in a public production deployment.

`Czumio_SECRETS_KEY` must be a base64-encoded 32-byte value and must be kept
outside Git and PostgreSQL. Losing the key makes stored provider credentials
and stream URLs unrecoverable. Use a unique key per deployment and include it
in your secure backup and rotation plan.

## Languages

The web UI supports English and Czech. A saved EN/CZ choice takes precedence;
on a first visit, the app uses the first supported language in the browser's
`Accept-Language` preference list and falls back to English. The language
switch is available on the landing page, sign-in page and inside the workspace.
The selected language is stored in the `nmctv_locale` cookie.

The native Compose app includes Czech resources for all common English strings,
including the custom Czumio screen, player, subtitle, server, party, MDBList and
settings resources. The Android app label, iOS SwiftUI shell, native profile PIN
prompts, local-network permission reason and downloads Live Activity widget are
also localised in English and Czech.

## Included foundation

- Responsive marketing entry, registration, login and protected workspace in EN/CZ
- Hashed password storage, HTTP-only database-backed sessions and auth throttling
- M3U and Xtream source management with encrypted credentials
- Safe provider fetch, M3U/Xtream parsers and workspace-scoped channel sync
- Imported channel browser with XMLTV programme guide (M3U url-tvg and Xtream xmltv.php)
- Xtream VOD movie and series catalogue import with category and title metadata
- On-demand Xtream season and episode import, grouped episode metadata and per-series sync status
- Source-scoped catalogue records, encrypted movie and episode stream addresses, and a personal watchlist
- Catalogue, library and episode APIs return metadata only; encrypted playback addresses stay server-side
- Shared web player for HLS, MPEG-TS, FLV and regular video files with encrypted user-bound sessions
- Same-origin streaming proxy with HTTP Range support, HLS segment/key/variant rewriting and per-request workspace/source authorisation
- Per-user movie and episode watch progress with periodic saves, resume-on-open and a Continue Watching workspace section (90% completion threshold)
- PostgreSQL schema, checksum-tracked migrations and Docker Compose
- TypeScript check, parser/address tests, PostgreSQL migration check,
  production build and authentication/API smoke tests

The shared player currently covers direct playback for HLS, MPEG-TS/FLV and regular media files. The streaming route requires the long-running Node.js runtime used by Docker Compose; bounded-duration serverless functions are not a supported production host for long-form playback. Use a persistent Node.js/container deployment or a dedicated media gateway. DRM-protected streams, subtitle selection, email verification, password recovery, MFA, OAuth, billing and
a public production deployment are not yet implemented.
Catalogue import currently supports Xtream sources; M3U remains supported for live
channels and XMLTV. XMLTV import currently supports plain XML responses (not gzipped
feeds); EPG programmes are matched using provider tvg-id/epg_channel_id values. Do not expose the current account system as a production-ready
public signup service until email verification, recovery, monitoring and
deployment-specific abuse protection are added. Provider secrets must never
be committed to Git.
