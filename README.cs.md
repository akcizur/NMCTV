# Czumio

Czumio je mediální SaaS platforma, jejímž hlavním produktem je webová aplikace.
Kotlin Multiplatform klienti zůstávají zachovanou vrstvou nativních aplikací.

## Rychlé spuštění — webová platforma

Požadavky: Node.js 26 LTS, npm a Docker Compose.

Zkopírujte lokální konfiguraci, změňte POSTGRES_PASSWORD a nastavte unikátní
šifrovací klíč o délce 32 bajtů v base64:

```bash
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
# vygenerovanou hodnotu vložte do Czumio_SECRETS_KEY v souboru .env
docker compose up --build
```

Otevřete http://localhost:3000. Webová služba poskytuje /api/health a /api/ready
pro kontrolu běhu aplikace a dostupnosti PostgreSQL.

Pro vývoj pouze frontendu:

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

Webové rozhraní podporuje češtinu a angličtinu. Zvolený jazyk se uloží do cookie;
při první návštěvě se použije první podporovaný jazyk z nastavení prohlížeče
a jinak angličtina. Češtinu podporuje také sdílené Compose rozhraní, název
aplikace pro Android, iOS SwiftUI obal a widget stahování. Podrobnosti jsou
v [web/README.md](web/README.md) a [českém webovém průvodci](web/README.cs.md).

Czumio obsahuje registraci a přihlášení e-mailem a heslem, bezpečné session
cookies, šifrovanou správu M3U/Xtream zdrojů, synchronizaci kanálů, XMLTV
televizní program, import Xtream katalogu včetně řad a epizod, společný
přehrávač HLS / MPEG-TS / souborů, osobní seznam titulů a průběh sledování
s pokračováním. Fakturace, DRM přehrávání a veřejná hostovaná SaaS služba
zůstávají budoucími částmi projektu.

## Veřejný web projektu

Informační a propagační web je publikován na https://akcizur.github.io/NMCTV/. Obsahuje úvodní stránku, odkazy na projekt, dokumentaci v češtině a angličtině a informace o projektu. GitHub Actions automaticky publikuje obsah složky `site/` po změnách sloučených do `main`; GitHub Pages nehostuje SaaS backend ani mediální streamy.

## Struktura repozitáře

- `site/` — statická landing page, odkazy, dokumentace a stránka O projektu pro GitHub Pages (EN/CZ).
- `web/` — SaaS aplikace v Next.js, Reactu a TypeScriptu, API, PostgreSQL schéma,
  Dockerfile a dokumentace webové aplikace.
- `compose.yaml` — lokální stack webu a PostgreSQL.
- `composeApp/src/commonMain/kotlin/com/akcizur/nmctv/` — oddělený Czumio
  Kotlin/Compose balíček.
- `composeApp/`, `androidApp/`, `iosApp/` — zachované zdrojové soubory
  Kotlin Multiplatform a nativních aplikací.
- `.github/workflows/` — CI pro web a nativní aplikace i automatické nasazení GitHub Pages.

## Nativní klienti

Projekt Kotlin Multiplatform / Compose Multiplatform je zachován z
NuvioMedia/NuvioDesktop pro Android, iOS, Windows, macOS a Linux. Původní projekt
nedeklaruje target JavaScript ani WebAssembly, proto je SaaS webová aplikace
oddělena do vlastní složky `web/`.

Společné Compose zdroje obsahují anglické a české texty pro hlavní rozhraní,
nastavení, přehrávač, titulky, mediální servery, MDBList, hodnocení a společné
sledování.

## Git remotes a aktualizace upstreamu

Po klonování obnovte standardní vzdálené repozitáře:

```bash
bash scripts/setup-remotes.sh
```

Ve Windows PowerShellu:

```powershell
.\scripts\setup-remotes.ps1
```

`origin` ukazuje na tento repozitář Czumio; `upstream` na původní repozitář
NuvioDesktop. Aktualizace upstreamu stáhnete příkazem `git fetch upstream`.

## Licence a atribuce

Czumio je odvozené dílo založené na NuvioMedia/NuvioDesktop. Původní upstream
zdroje, deklarovaný submodul MPVKit a příslušná oznámení zůstávají zachovány.
Projekt je distribuován pod GNU General Public License v3.0 (GPL-3.0); viz
soubor LICENSE.

Upstream projekt je ve fázi alpha; fork přebírá jeho technická omezení a
příslušné povinnosti vůči licencím třetích stran.
