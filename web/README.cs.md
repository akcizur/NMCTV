# Czumio Web

Hlavním produktem Czumio je webová SaaS aplikace postavená na Next.js, Reactu
a TypeScriptu. Zdrojové kódy, API routy, PostgreSQL schéma i konfigurace
nasazení jsou součástí tohoto repozitáře.

## Lokální vývoj

Požadavky: Node.js 26 LTS, npm a Docker Compose.

1. Zkopírujte kořenovou šablonu prostředí: `cp .env.example .env`.
2. Změňte lokální heslo PostgreSQL v souboru `.env`.
3. Vygenerujte šifrovací klíč a vložte jej do `Czumio_SECRETS_KEY`:
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
4. Spusťte databázi a webovou aplikaci: `docker compose up --build`.

Otevřete http://localhost:3000.

Pro vývoj pouze frontendu:

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

Routa `/api/health` kontroluje webový proces. `/api/ready` kontroluje také
připojení k PostgreSQL a při nedostupné databázi vrací HTTP 503.

Databázové migrace jsou verzované v `database/migrations` a před spuštěním
Docker webu se aplikují automaticky. Při lokálním vývoji spusťte
`npm run db:migrate` po nastavení `DATABASE_URL` v prostředí.

## Jazyky

Webové rozhraní podporuje češtinu a angličtinu. Uložená volba EN/CZ má přednost;
při první návštěvě aplikace zvolí první podporovaný jazyk ze seznamu
`Accept-Language` v prohlížeči a pokud žádný nepodporovaný jazyk nenajde,
použije angličtinu. Přepínač jazyka je na úvodní stránce, při přihlášení
a uvnitř workspace. Volba se ukládá do cookie `nmctv_locale`.

Nativní Compose aplikace obsahuje české překlady všech společných anglických
textových zdrojů včetně vlastního panelu Czumio, nastavení, přehrávače, titulků,
serverů, MDBList, hodnocení a společného sledování. Přeložen je také název
aplikace pro Android, iOS SwiftUI obal, PIN dialog, text oprávnění pro místní
síť a widget průběhu stahování.

## Mediální zdroje a synchronizace kanálů

Workspace podporuje M3U playlisty a Xtream seznamy živých kanálů. Zdroj lze
uložit, aktivovat/pozastavit, synchronizovat a odebrat. Synchronizace importuje
až 5 000 záznamů kanálů na zdroj. Adresy streamů jsou šifrované pomocí
AES-256-GCM; API vrací pouze metadata kanálů.

Požadavky na poskytovatele používají přímá HTTP(S) spojení připnutá k veřejným
IP adresám získaným přes DNS. Soukromé, loopback, link-local, rezervované
a dokumentační adresy jsou odmítány. Přesměrování se znovu ověřují a jejich
počet je omezen; povolené porty jsou na seznamu, požadavky mají časový limit
a maximální velikost odpovědi. Opatření snižují riziko SSRF a DNS rebindingu,
ale nenahrazují síťová pravidla pro odchozí provoz v produkčním nasazení.

`Czumio_SECRETS_KEY` musí být 32bajtová hodnota zakódovaná v base64 a musí
zůstat mimo Git a PostgreSQL. Při ztrátě klíče nebude možné uložené údaje
poskytovatelů a adresy streamů dešifrovat. Pro každé nasazení použijte
samostatný klíč a zahrňte jej do zabezpečeného zálohování i plánu rotace.

## Implementovaný základ

- Responzivní úvodní stránka, registrace, přihlášení a zabezpečený workspace v EN/CZ
- Hashování hesel, HTTP-only databázové relace a omezení pokusů o přihlášení
- Správa M3U a Xtream zdrojů se šifrovanými přihlašovacími údaji
- Bezpečné načítání poskytovatelů, parsery M3U/Xtream a synchronizace kanálů v rámci workspace
- Prohlížeč importovaných kanálů s XMLTV televizním programem (M3U url-tvg a Xtream xmltv.php)
- Import filmů a seriálů z Xtream včetně kategorií a metadat titulů
- Import řad a epizod Xtream na vyžádání, seskupená metadata epizod a stav synchronizace jednotlivých seriálů
- Katalogové záznamy oddělené podle zdroje, šifrované filmové a epizodní stream URL a osobní seznam titulů
- API katalogu, knihovny a epizod vrací pouze metadata; šifrované adresy přehrávání zůstávají na serveru
- Společný webový přehrávač pro HLS, MPEG-TS, FLV a běžné videosoubory se šifrovanými relacemi vázanými na uživatele
- Streamovací proxy na stejné doméně s HTTP Range, přepisem HLS segmentů/klíčů/variant a kontrolou oprávnění workspace a zdroje při každém požadavku
- Průběh sledování filmů a epizod pro každého uživatele, průběžné ukládání, obnovení pozice a sekce Pokračovat ve sledování (dokončení při 90 %)
- PostgreSQL schéma, migrace s kontrolou checksumů a Docker Compose
- TypeScript kontrola, parserové a adresní testy, kontrola migrací, produkční build a autentizační/API smoke test
- Kontrola shody EN/CZ překladových klíčů a formátovacích parametrů webu i nativních Compose zdrojů

Společný přehrávač aktuálně podporuje přímé přehrávání HLS, MPEG-TS/FLV a běžných videosouborů. Streamovací route vyžaduje dlouho běžící Node.js runtime používaný v Docker Compose; serverless funkce s omezenou délkou běhu nejsou podporovaným produkčním prostředím pro dlouhé filmy. Použijte trvalý Node.js/kontejnerový hosting nebo samostatnou mediální gateway. DRM chráněné streamy,
výběr titulků, ověření e-mailu, obnova hesla,
MFA, OAuth, fakturace a veřejné produkční nasazení zatím nejsou implementovány.
Import katalogu aktuálně podporuje Xtream zdroje; M3U zůstává podporováno
pro živé kanály a XMLTV. XMLTV import
momentálně podporuje běžné XML odpovědi (nikoli gzip feedy); pořady se párují
podle hodnot `tvg-id` / `epg_channel_id`.

Současný systém účtů nezpřístupňujte jako produkční veřejnou registraci, dokud
nebudou doplněny ověření e-mailu, obnova účtu, monitoring a ochrana proti
zneužití specifická pro nasazení. Přihlašovací údaje poskytovatelů nikdy
neukládejte do Git.
