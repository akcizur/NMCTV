import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = resolve(root, "site");
const pages = ["index.html", "links.html", "docs.html", "about.html", "404.html"];
const sitemapPages = ["", "links.html", "docs.html", "about.html"];
const read = (path) => readFile(resolve(site, path), "utf8");

const script = await read("assets/site.js");
const baseStyles = await read("assets/site.css");
const themeStyles = await read("assets/zen-theme.css");
const dictionaryMatch = /en:\s*\{([\s\S]*?)\n\s*\},\s*cs:\s*\{([\s\S]*?)\n\s*\}\s*\};/.exec(script);
assert.ok(dictionaryMatch, "Both language dictionaries must exist.");
assert.match(themeStyles, /--bg:\s*#08090b/i, "The graphite dark background token must be present.");
assert.match(themeStyles, /--text:\s*#f3f4f6/i, "The graphite foreground token must be present.");
assert.match(themeStyles, /:root\[data-theme="light"\]/, "A selectable light theme must be present.");
assert.match(themeStyles, /--bg:\s*#f4f5f7/i, "The light background token must be present.");
assert.ok(themeStyles.includes(".theme-switch {") && themeStyles.includes("border-radius: 50%"), "The theme control must be circular.");
assert.match(baseStyles, /\.button\s*\{[^}]*border-radius:\s*var\(--pill\)/s, "Primary buttons must remain pill-shaped.");

function dictionaryKeys(block) {
  return new Set([...block.matchAll(/"([^"]+)":/gm)].map((match) => match[1]));
}
const enKeys = dictionaryKeys(dictionaryMatch[1]);
const csKeys = dictionaryKeys(dictionaryMatch[2]);
assert.deepEqual([...enKeys].filter((key) => !csKeys.has(key)), [], "Every EN key needs a CZ translation.");
assert.deepEqual([...csKeys].filter((key) => !enKeys.has(key)), [], "Every CZ key needs an EN translation.");

let translatedReferences = 0;
let checkedLocalLinks = 0;

for (const page of pages) {
  const html = await read(page);
  assert.match(html, /<!doctype html>/i, page + " must have an HTML5 doctype.");
  assert.match(html, /<meta charset="utf-8">/i, page + " must declare UTF-8.");
  assert.match(html, /name="viewport"/i, page + " must include a responsive viewport.");
  assert.match(html, /data-language-toggle/, page + " must include the language switch.");
  assert.match(html, /data-theme-toggle/, page + " must include the appearance switch.");
  assert.match(html, /assets\/site\.css/, page + " must load the shared stylesheet.");
  assert.match(html, /assets\/zen-theme\.css/, page + " must load the Zen theme layer.");
  assert.match(html, /fonts\.googleapis\.com\/css2/, page + " must load the theme typefaces.");
  assert.match(html, /theme-color" content="#08090b"/, page + " must start with the graphite browser theme color.");
  assert.match(html, /localStorage\.getItem\("nmctv-site-theme"\)/, page + " must restore the saved theme before stylesheets load.");
  assert.match(html, /assets\/site\.js/, page + " must load the language script.");

  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  for (const match of html.matchAll(/\bdata-i18n="([^"]+)"/g)) {
    const key = match[1];
    assert.ok(enKeys.has(key), page + " references missing EN key: " + key);
    assert.ok(csKeys.has(key), page + " references missing CZ key: " + key);
    translatedReferences += 1;
  }

  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const target = match[1];
    if (target.startsWith("#")) {
      assert.ok(ids.has(target.slice(1)), page + " has a broken anchor: " + target);
      continue;
    }
    if (!target.startsWith("./")) continue;
    const relative = target.split(/[?#]/, 1)[0];
    const resolved = resolve(site, relative);
    assert.ok(resolved.startsWith(site + "/"), page + " contains a path escaping the site folder.");
    await access(resolved);
    checkedLocalLinks += 1;
  }
}

assert.match(script, /nmctv-site-theme/, "The selected theme must persist in local storage.");
assert.match(script, /function setTheme\(/, "The appearance toggle must apply the selected theme.");
assert.match(script, /data-theme-toggle/, "The appearance script must bind the theme control.");

const nodeCheck = spawnSync(process.execPath, ["--check", resolve(site, "assets/site.js")], { encoding: "utf8" });
assert.equal(nodeCheck.status, 0, "The language switch script must be valid JavaScript: " + nodeCheck.stderr);

const sitemap = await read("sitemap.xml");
for (const page of sitemapPages) {
  const url = "https://akcizur.github.io/NMCTV/" + page;
  assert.ok(sitemap.includes(url), "The sitemap must include " + url);
}

assert.ok((await read(".nojekyll")) === "", ".nojekyll must be present and empty.");
assert.ok((await read("robots.txt")).includes("sitemap.xml"), "robots.txt must reference the sitemap.");

process.stdout.write(
  "NMCTV Pages checks passed: " + pages.length + " HTML pages, " +
  translatedReferences + " bilingual UI references, " + checkedLocalLinks +
  " local assets/links and valid JavaScript.\n",
);
