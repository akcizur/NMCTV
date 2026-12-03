# Czumio

Czumio is a web-first media SaaS platform. The online web product is the
primary surface; Kotlin Multiplatform clients are retained as a native
application layer.

## Quick start — web platform

Requirements: Node.js 26 LTS, npm and Docker Compose.

Copy the local environment template, change POSTGRES_PASSWORD and set a unique
32-byte base64 encryption key, then run:

    cp .env.example .env
    node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
    # paste the generated value into Czumio_SECRETS_KEY in .env
    docker compose up --build

Open http://localhost:3000. The web service exposes /api/health and
/api/ready for process and PostgreSQL readiness checks.

For frontend-only development:

    cd web
    cp .env.example .env.local
    npm install
    npm run dev

The web interface is available in English and Czech. It uses a saved EN/CZ
language choice and can select a first language from the browser preferences.
The common Compose UI, Android app label, iOS SwiftUI shell and downloads widget
also include Czech resources. More details are in web/README.md
(Czech guide: web/README.cs.md).

Czumio includes email/password registration, secure session cookies, encrypted
M3U/Xtream source management, channel synchronisation, an XMLTV programme guide,
Xtream movie/series catalogue import, season and episode details, a shared HLS /
MPEG-TS / file player, a personal watchlist and per-user Continue Watching progress.
Billing, DRM playback and a public hosted SaaS service remain future work.

## Public project website

The public information and promotional site is published at https://akcizur.github.io/NMCTV/. It contains the landing page, project links, bilingual documentation and project background. GitHub Actions automatically deploys the contents of `site/` after changes are merged to `main`; the Pages site does not host the SaaS backend or media streams.

## Repository layout

- site/ — static GitHub Pages landing page, links, documentation and about pages (EN/CZ).
- web/ — Next.js, React and TypeScript SaaS application, API routes,
  PostgreSQL schema, Dockerfile and web development guide.
- compose.yaml — local web + PostgreSQL stack.
- composeApp/src/commonMain/kotlin/com/akcizur/nmctv/ — isolated Czumio
  Kotlin/Compose extension package.
- composeApp/, androidApp/, iosApp/ — retained Kotlin Multiplatform
  and native application sources from upstream.
- .github/workflows/ — web and native CI plus automatic GitHub Pages deployment.

## Native clients

The Kotlin Multiplatform / Compose Multiplatform project is retained from
NuvioMedia/NuvioDesktop for Android, iOS, Windows, macOS and Linux. The
upstream project does not declare a JavaScript or WebAssembly target; the
SaaS web app therefore lives in its own web/ application inside this repo.

## Git remotes and upstream updates

After cloning, restore the standard remotes:

    bash scripts/setup-remotes.sh

On Windows PowerShell, run:

    .\scripts\setup-remotes.ps1

origin points to this Czumio repository; upstream points to the original
NuvioDesktop repository. To fetch upstream changes, use git fetch upstream.

## License and attribution

Czumio is a derivative work based on NuvioMedia/NuvioDesktop.
Original upstream source, the declared MPVKit submodule and applicable
notices are retained. The project is distributed under the GNU General
Public License v3.0 (GPL-3.0); see LICENSE.

The upstream project is alpha software; this fork inherits its technical
limitations and applicable third-party license obligations.
