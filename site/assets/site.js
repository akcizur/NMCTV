(() => {
  const translations = {
    en: {
      "skip":"Skip to content",
      "404.title":"This page <span class=\"muted-text\">is missing.</span>","404.copy":"The address may have changed, or the page may no longer exist.","404.cta":"Back to NMCTV <span aria-hidden=\"true\">→</span>",
      "nav.home":"Home","nav.links":"Links","nav.docs":"Docs","nav.about":"About","nav.github":"GitHub <span aria-hidden=\"true\">↗</span>",
      "footer.note":"An independent, web-first media project.",
      "hero.eyebrow":"WEB-FIRST MEDIA PLATFORM",
      "hero.title":"Your media.<br><span class=\"muted-text\">One calm home.</span>",
      "hero.lead":"Live TV, movies and series brought together in a focused web media experience. Keep your sources, library and viewing progress in one place.",
      "hero.primary":"Explore the project <span aria-hidden=\"true\">↗</span>","hero.secondary":"Why NMCTV <span aria-hidden=\"true\">→</span>",
      "hero.notice":"Self-hosted preview. A public hosted SaaS instance is not available yet.","hero.artCaption":"ONE MEDIA SPACE",
      "strip.one":"01 — SOURCES","strip.oneValue":"M3U + Xtream","strip.two":"02 — LIBRARY","strip.twoValue":"Movies + series","strip.three":"03 — PLAYER","strip.threeValue":"HLS + MPEG-TS","strip.four":"04 — LANGUAGE",
      "features.eyebrow":"MADE TO FEEL CONNECTED","features.title":"A media space<br><span class=\"muted-text\">that stays in sync.</span>","features.lead":"A growing web-first foundation that brings your media sources and everyday watching together.",
      "features.liveTitle":"Live TV &amp; guide","features.liveCopy":"Connect M3U or Xtream sources, browse channels and follow programme data through XMLTV.",
      "features.catalogueTitle":"Movies &amp; series","features.catalogueCopy":"Import an Xtream catalogue with titles, artwork, seasons and episode details.",
      "features.playerTitle":"One shared player","features.playerCopy":"A common playback layer supports HLS, MPEG-TS, FLV and regular media files.",
      "features.progressTitle":"Continue watching","features.progressCopy":"Save your movie and episode position and resume where you left off.",
      "build.eyebrow":"OPEN PROJECT · ACTIVE DEVELOPMENT","build.title":"Built in the open.<br><span class=\"muted-text\">Designed to grow.</span>",
      "build.copy":"Explore the source, read the setup guide or follow development on GitHub. NMCTV is still evolving — this page describes the current project, not a finished hosted service.",
      "build.cta":"View source on GitHub <span aria-hidden=\"true\">↗</span>",
      "bottom.eyebrow":"START HERE","bottom.title":"Curious how it works?","bottom.copy":"The docs explain what is included, what you need and how to run NMCTV locally.","bottom.cta":"Read the getting started guide <span aria-hidden=\"true\">→</span>",
      "links.eyebrow":"THE PROJECT, CONNECTED","links.title":"Useful <span class=\"muted-text\">destinations.</span>","links.lead":"Everything around NMCTV in one place — source code, guides and development activity.",
      "links.group.project":"PROJECT","links.repo":"Main repository","links.repoSub":"Source code, releases and project overview","links.web":"Web SaaS source","links.webSub":"Next.js application, API and database layer","links.releases":"Releases","links.releasesSub":"Published source and client builds",
      "links.group.docs":"DOCUMENTATION","links.publicDocs":"Public project guide","links.publicDocsSub":"Getting started, features and current limitations","links.webDocs":"Web developer guide (EN)","links.webDocsSub":"Development, security and deployment notes","links.webDocsCs":"Web developer guide (CZ)","links.webDocsCsSub":"Český průvodce vývojem webové aplikace",
      "links.group.community":"DEVELOPMENT","links.issues":"Issues &amp; ideas","links.issuesSub":"Report a problem or suggest an improvement","links.actions":"Builds &amp; automation","links.actionsSub":"Continuous integration and Pages deployment","links.upstream":"Upstream project","links.upstreamSub":"NuvioDesktop — original project base","links.hostingNote":"There is no public NMCTV hosted app URL yet. The repository contains the web application and instructions to run it yourself.",
      "docs.sidebar":"DOCUMENTATION","docs.toc.overview":"Overview","docs.toc.features":"What is included","docs.toc.setup":"Run locally","docs.toc.security":"Security notes","docs.toc.status":"Project status",
      "docs.eyebrow":"START HERE","docs.title":"NMCTV <span class=\"muted-text\">documentation.</span>","docs.lead":"A practical overview of the web application, its current features and how to start a local instance.",
      "docs.overviewTitle":"What is NMCTV?","docs.overviewCopy":"NMCTV is a web-first media platform in active development. It brings live TV sources, an Xtream media catalogue and a shared web player into one workspace. The public GitHub Pages site is informational only; it does not host the application backend.",
      "docs.featuresTitle":"What is included","docs.feature1":"M3U and Xtream source management, channel synchronisation and XMLTV programme guide.","docs.feature2":"Xtream movies, series, seasons and episode metadata.","docs.feature3":"Shared playback for HLS, MPEG-TS, FLV and regular media files.","docs.feature4":"Personal watchlist, per-user watch progress and Continue Watching.","docs.feature5":"English and Czech interface.",
      "docs.setupTitle":"Run NMCTV locally","docs.setupLead":"The web app runs with Docker Compose and PostgreSQL. You need Node.js 26 LTS, npm and Docker Compose for the development workflow.",
      "docs.requirements":"REQUIREMENTS","docs.setupSecret":"Edit .env: change POSTGRES_PASSWORD and put a new 32-byte base64 key into NMCTV_SECRETS_KEY. Generate a key with:","docs.setupStart":"Start the database and web application:","docs.setupOpen":"Open","docs.fullGuide":"Read the complete web developer guide ↗",
      "docs.securityTitle":"Security notes","docs.security1":"Provider credentials and stream addresses are encrypted server-side; they are not returned by catalogue APIs.","docs.security2":"Keep NMCTV_SECRETS_KEY outside Git. Losing it makes stored provider secrets unrecoverable.","docs.security3":"The media proxy requires a long-running Node.js or container runtime. Bounded serverless functions are not suitable for long-form playback.","docs.security4":"Before public production signup, add email verification, account recovery, monitoring and deployment-specific abuse protection.",
      "docs.statusTitle":"Current status","docs.statusCopy":"NMCTV is an active development project. DRM playback, subtitle selection, billing and a public hosted service are not available yet. Playback has not been validated against every IPTV provider or device; compatibility depends on the stream format, browser and provider.","docs.statusLabel":"SELF-HOSTED PREVIEW","docs.statusMeta":"Source available · hosted service not yet public",
      "about.eyebrow":"A PROJECT WITH A CLEAR DIRECTION","about.title":"Media should feel <span class=\"muted-text\">simple.</span>","about.lead":"NMCTV is being built around one idea: a focused place for the media sources you already use, without turning the experience into another complicated control room.",
      "about.webTitle":"Web first","about.webCopy":"The primary product direction is an online web platform. Native Kotlin Multiplatform code remains part of the repository, while the SaaS web application lives in its own web directory.",
      "about.openTitle":"Open development","about.openCopy":"Source code, issues and build automation are public. The project is still in active development, and its status and limitations are documented openly.",
      "about.controlTitle":"Your sources, your control","about.controlCopy":"NMCTV connects to user-provided M3U and Xtream sources. It does not provide television channels, films or subscription content itself.",
      "about.credits":"CREDITS &amp; LICENSING","about.basedTitle":"Built on an existing foundation.","about.basedCopy":"NMCTV is a derivative project based on NuvioMedia/NuvioDesktop. The original source, upstream notices and third-party licence obligations are retained. The repository is distributed under GNU GPL v3.0.","about.license":"Read the licence ↗",
      "about.endTitle":"Follow the build.","about.endCopy":"See what is changing, report issues or explore the source repository.","about.endCta":"NMCTV on GitHub <span aria-hidden=\"true\">↗</span>"
    },
    cs: {
      "skip":"Přeskočit na obsah",
      "404.title":"Tato stránka <span class=\"muted-text\">chybí.</span>","404.copy":"Adresa se mohla změnit nebo stránka už neexistuje.","404.cta":"Zpět na NMCTV <span aria-hidden=\"true\">→</span>",
      "nav.home":"Domů","nav.links":"Odkazy","nav.docs":"Dokumentace","nav.about":"O projektu","nav.github":"GitHub <span aria-hidden=\"true\">↗</span>",
      "footer.note":"Nezávislý mediální projekt s prioritou webu.",
      "hero.eyebrow":"WEBOVÁ MEDIÁLNÍ PLATFORMA",
      "hero.title":"Vaše média.<br><span class=\"muted-text\">Jedno klidné místo.</span>",
      "hero.lead":"Živé vysílání, filmy a seriály v jednom soustředěném webovém prostředí. Zdroje, knihovnu i průběh sledování máte na jednom místě.",
      "hero.primary":"Prozkoumat projekt <span aria-hidden=\"true\">↗</span>","hero.secondary":"Proč NMCTV <span aria-hidden=\"true\">→</span>",
      "hero.notice":"Vlastní hostování / preview. Veřejná hostovaná SaaS instance zatím není k dispozici.","hero.artCaption":"JEDEN MEDIÁLNÍ PROSTOR",
      "strip.one":"01 — ZDROJE","strip.oneValue":"M3U + Xtream","strip.two":"02 — KNIHOVNA","strip.twoValue":"Filmy + seriály","strip.three":"03 — PŘEHRÁVAČ","strip.threeValue":"HLS + MPEG-TS","strip.four":"04 — JAZYK",
      "features.eyebrow":"VŠE PROPOJENÉ","features.title":"Mediální prostor,<br><span class=\"muted-text\">který drží krok.</span>","features.lead":"Rozvíjející se webový základ propojuje vaše mediální zdroje a každodenní sledování.",
      "features.liveTitle":"Živá TV a program","features.liveCopy":"Připojte M3U nebo Xtream zdroje, procházejte kanály a sledujte program přes XMLTV.",
      "features.catalogueTitle":"Filmy a seriály","features.catalogueCopy":"Importujte Xtream katalog včetně titulů, plakátů, řad a podrobností epizod.",
      "features.playerTitle":"Jeden společný přehrávač","features.playerCopy":"Společná vrstva přehrávání podporuje HLS, MPEG-TS, FLV i běžné videosoubory.",
      "features.progressTitle":"Pokračovat ve sledování","features.progressCopy":"Uložte pozici filmu nebo epizody a pokračujte přesně tam, kde jste skončili.",
      "build.eyebrow":"OTEVŘENÝ PROJEKT · AKTIVNÍ VÝVOJ","build.title":"Vývoj otevřeně.<br><span class=\"muted-text\">Prostor pro růst.</span>",
      "build.copy":"Prozkoumejte zdrojový kód, přečtěte si návod nebo sledujte vývoj na GitHubu. NMCTV se stále vyvíjí — tato stránka popisuje aktuální projekt, nikoli hotovou hostovanou službu.",
      "build.cta":"Zdrojový kód na GitHubu <span aria-hidden=\"true\">↗</span>",
      "bottom.eyebrow":"ZAČNĚTE ZDE","bottom.title":"Zajímá vás, jak funguje?","bottom.copy":"Dokumentace vysvětluje současné funkce, požadavky a spuštění NMCTV na vlastním zařízení.","bottom.cta":"Přečíst průvodce spuštěním <span aria-hidden=\"true\">→</span>",
      "links.eyebrow":"PROJEKT NA JEDNOM MÍSTĚ","links.title":"Užitečné <span class=\"muted-text\">odkazy.</span>","links.lead":"Vše kolem NMCTV přehledně — zdrojový kód, návody a vývoj.",
      "links.group.project":"PROJEKT","links.repo":"Hlavní repozitář","links.repoSub":"Zdrojový kód, vydání a přehled projektu","links.web":"Zdroj webové SaaS aplikace","links.webSub":"Next.js aplikace, API a databázová vrstva","links.releases":"Vydání","links.releasesSub":"Publikovaný zdrojový kód a sestavení klientů",
      "links.group.docs":"DOKUMENTACE","links.publicDocs":"Veřejný průvodce projektem","links.publicDocsSub":"Začínáme, funkce a aktuální omezení","links.webDocs":"Průvodce vývojem webu (EN)","links.webDocsSub":"Vývoj, zabezpečení a nasazení","links.webDocsCs":"Průvodce vývojem webu (CZ)","links.webDocsCsSub":"Český průvodce vývojem webové aplikace",
      "links.group.community":"VÝVOJ","links.issues":"Problémy a nápady","links.issuesSub":"Nahlaste chybu nebo navrhněte vylepšení","links.actions":"Sestavení a automatizace","links.actionsSub":"Průběžné testy a nasazení GitHub Pages","links.upstream":"Původní projekt","links.upstreamSub":"NuvioDesktop — původní základ projektu","links.hostingNote":"Veřejná adresa hostované aplikace NMCTV zatím neexistuje. Repozitář obsahuje webovou aplikaci i návod k vlastnímu spuštění.",
      "docs.sidebar":"DOKUMENTACE","docs.toc.overview":"Přehled","docs.toc.features":"Součásti projektu","docs.toc.setup":"Lokální spuštění","docs.toc.security":"Bezpečnost","docs.toc.status":"Stav projektu",
      "docs.eyebrow":"ZAČNĚTE ZDE","docs.title":"Dokumentace <span class=\"muted-text\">NMCTV.</span>","docs.lead":"Praktický přehled webové aplikace, aktuálních funkcí a spuštění vlastní instance.",
      "docs.overviewTitle":"Co je NMCTV?","docs.overviewCopy":"NMCTV je webová mediální platforma v aktivním vývoji. Propojuje zdroje živého vysílání, katalog médií Xtream a společný webový přehrávač do jednoho workspace. Veřejný web GitHub Pages slouží pouze jako informační stránka; backend aplikace nehostuje.",
      "docs.featuresTitle":"Co je součástí","docs.feature1":"Správa M3U a Xtream zdrojů, synchronizace kanálů a televizní program XMLTV.","docs.feature2":"Filmy, seriály, řady a metadata epizod z Xtream.","docs.feature3":"Společné přehrávání HLS, MPEG-TS, FLV a běžných videosouborů.","docs.feature4":"Osobní seznam titulů, průběh sledování a pokračování ve sledování.","docs.feature5":"České a anglické rozhraní.",
      "docs.setupTitle":"Spuštění NMCTV lokálně","docs.setupLead":"Webová aplikace běží přes Docker Compose a PostgreSQL. Pro vývoj potřebujete Node.js 26 LTS, npm a Docker Compose.",
      "docs.requirements":"POŽADAVKY","docs.setupSecret":"Upravte .env: změňte POSTGRES_PASSWORD a vložte nový 32bajtový base64 klíč do NMCTV_SECRETS_KEY. Vygenerujte jej příkazem:","docs.setupStart":"Spusťte databázi a webovou aplikaci:","docs.setupOpen":"Otevřete","docs.fullGuide":"Úplný průvodce vývojem webové aplikace ↗",
      "docs.securityTitle":"Bezpečnostní poznámky","docs.security1":"Přihlašovací údaje poskytovatelů a adresy streamů jsou šifrované na serveru a katalogová API je nevracejí.","docs.security2":"Uchovávejte NMCTV_SECRETS_KEY mimo Git. Při jeho ztrátě nelze uložená tajemství poskytovatelů obnovit.","docs.security3":"Mediální proxy vyžaduje dlouho běžící Node.js nebo kontejnerový runtime. Serverless funkce s omezenou délkou běhu nejsou vhodné pro dlouhé přehrávání.","docs.security4":"Před otevřením veřejné registrace doplňte ověření e-mailu, obnovu účtu, monitoring a ochranu proti zneužití pro konkrétní nasazení.",
      "docs.statusTitle":"Aktuální stav","docs.statusCopy":"NMCTV je aktivní vývojový projekt. DRM přehrávání, výběr titulků, fakturace ani veřejná hostovaná služba zatím nejsou k dispozici. Přehrávání nebylo ověřeno u všech IPTV poskytovatelů a zařízení; kompatibilita závisí na formátu streamu, prohlížeči a poskytovateli.","docs.statusLabel":"PREVIEW PRO VLASTNÍ HOSTOVÁNÍ","docs.statusMeta":"Zdrojový kód dostupný · hostovaná služba zatím neveřejná",
      "about.eyebrow":"PROJEKT S JASNÝM SMĚREM","about.title":"Média mají být <span class=\"muted-text\">jednoduchá.</span>","about.lead":"NMCTV vzniká kolem jedné myšlenky: nabídnout přehledné místo pro mediální zdroje, které už používáte, bez dalšího komplikovaného ovládacího centra.",
      "about.webTitle":"Nejdřív web","about.webCopy":"Hlavním směrem produktu je online webová platforma. Nativní Kotlin Multiplatform kód zůstává součástí repozitáře, zatímco SaaS webová aplikace žije ve vlastní složce web.",
      "about.openTitle":"Otevřený vývoj","about.openCopy":"Zdrojový kód, issues i automatizace sestavení jsou veřejné. Projekt je stále ve vývoji a jeho stav i omezení jsou otevřeně popsány.",
      "about.controlTitle":"Vaše zdroje, vaše kontrola","about.controlCopy":"NMCTV se připojuje k uživatelem dodaným M3U a Xtream zdrojům. Samo neposkytuje televizní kanály, filmy ani předplacený obsah.",
      "about.credits":"AUTOŘI A LICENCE","about.basedTitle":"Postaveno na existujícím základu.","about.basedCopy":"NMCTV je odvozený projekt založený na NuvioMedia/NuvioDesktop. Původní zdroje, upstream oznámení a licenční povinnosti třetích stran zůstávají zachovány. Repozitář je distribuován pod GNU GPL v3.0.","about.license":"Přečíst licenci ↗",
      "about.endTitle":"Sledujte vývoj.","about.endCopy":"Podívejte se na změny, nahlaste problém nebo prozkoumejte zdrojový repozitář.","about.endCta":"NMCTV na GitHubu <span aria-hidden=\"true\">↗</span>"
    }
  };

  function syncThemeControls(theme) {
    const light = theme === "light";
    const czech = document.documentElement.lang === "cs";
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.textContent = light ? "☼" : "◐";
      const label = czech ? "Přepnout světlý motiv" : "Toggle light theme";
      button.setAttribute("aria-label", label);
      button.title = label;
      button.setAttribute("aria-pressed", light ? "true" : "false");
    });
  }

  function setTheme(theme, persist = false) {
    const selected = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = selected;
    document.documentElement.style.colorScheme = selected;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", selected === "light" ? "#f4f5f7" : "#08090b");
    syncThemeControls(selected);
    if (persist) {
      try { localStorage.setItem("nmctv-site-theme", selected); } catch { /* Storage may be disabled. */ }
    }
  }

  function setLanguage(language) {
    const lang = language === "cs" ? "cs" : "en";
    const dictionary = translations[lang];
    document.documentElement.lang = lang;
    syncThemeControls(document.documentElement.dataset.theme || "dark");
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const key = element.getAttribute("data-i18n");
      if (key && Object.prototype.hasOwnProperty.call(dictionary, key)) {
        element.innerHTML = dictionary[key];
      }
    });
    document.querySelectorAll("[data-language-toggle]").forEach((button) => {
      button.textContent = lang === "en" ? "CZ" : "EN";
      button.setAttribute("aria-label", lang === "en" ? "Přepnout jazyk na češtinu" : "Switch language to English");
      button.setAttribute("aria-pressed", lang === "cs" ? "true" : "false");
    });
    document.querySelectorAll("[data-current-year]").forEach((element) => {
      element.textContent = String(new Date().getFullYear());
    });
    try { localStorage.setItem("nmctv-site-language", lang); } catch { /* Storage may be disabled. */ }
  }

  let preferred = "en";
  try {
    const saved = localStorage.getItem("nmctv-site-language");
    if (saved === "cs" || saved === "en") preferred = saved;
    else if (navigator.language.toLowerCase().startsWith("cs")) preferred = "cs";
  } catch { /* Use English if storage is unavailable. */ }
  setLanguage(preferred);

  setTheme(document.documentElement.dataset.theme || "dark");
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const current = document.documentElement.dataset.theme || "dark";
      setTheme(current === "dark" ? "light" : "dark", true);
    });
  });

  document.querySelectorAll("[data-language-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      setLanguage(document.documentElement.lang === "en" ? "cs" : "en");
    });
  });
})();