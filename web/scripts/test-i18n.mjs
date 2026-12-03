import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const read = (path) => readFile(resolve(root, path), "utf8");

const dictionarySource = await read("src/lib/i18n.tsx");
const enStart = dictionarySource.indexOf("  en: {");
const csStart = dictionarySource.indexOf("  cs: {");
const dictionaryEnd = dictionarySource.indexOf("\n};\n\ntype LocaleContextValue", csStart);
assert.ok(enStart >= 0 && csStart > enStart && dictionaryEnd > csStart, "Both locale dictionaries must exist.");

const enBlock = dictionarySource.slice(enStart, csStart);
const csBlock = dictionarySource.slice(csStart, dictionaryEnd);

function keys(block) {
  return [...block.matchAll(/^\s*"([^"]+)":/gm)].map((match) => match[1]);
}

const enKeys = keys(enBlock);
const csKeys = keys(csBlock);
assert.equal(new Set(enKeys).size, enKeys.length, "English dictionary contains duplicate keys.");
assert.equal(new Set(csKeys).size, csKeys.length, "Czech dictionary contains duplicate keys.");

const enSet = new Set(enKeys);
const csSet = new Set(csKeys);
assert.deepEqual(
  [...enSet].filter((key) => !csSet.has(key)),
  [],
  "Czech dictionary is missing English keys.",
);
assert.deepEqual(
  [...csSet].filter((key) => !enSet.has(key)),
  [],
  "English dictionary is missing Czech keys.",
);

function dictionaryValues(block) {
  const values = new Map();
  const matcher = /^\s*"([^"]+)":\s*("(?:\\.|[^"])*")\s*,?$/gm;
  for (const match of block.matchAll(matcher)) values.set(match[1], JSON.parse(match[2]));
  return values;
}

function interpolationTokens(value) {
  return [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)]
    .map((match) => match[1])
    .sort();
}

const enValues = dictionaryValues(enBlock);
const csValues = dictionaryValues(csBlock);
for (const key of enSet) {
  assert.deepEqual(
    interpolationTokens(csValues.get(key) ?? ""),
    interpolationTokens(enValues.get(key) ?? ""),
    "Translation changed interpolation placeholders for " + key,
  );
}

const uiFiles = [
  "src/lib/theme.tsx",
  "app/page.tsx",
  "app/login/auth-form.tsx",
  "app/workspace/workspace-client.tsx",
];
const referenced = new Set();
for (const path of uiFiles) {
  const source = await read(path);
  for (const match of source.matchAll(/\bt\("([^"]+)"\)/g)) {
    if (match[1] !== "<br>") referenced.add(match[1]);
  }
}
const missing = [...referenced].filter((key) => !enSet.has(key));
assert.deepEqual(missing, [], "UI references missing translation keys.");

const workspaceSource = await read("app/workspace/workspace-client.tsx");
const sectionKeysBlock = workspaceSource.match(/const sectionKeys[\s\S]*?\n};/i)?.[0] ?? "";
for (const match of sectionKeysBlock.matchAll(/:\s*"([^"]+)"/g)) {
  assert.ok(enSet.has(match[1]), "Missing section translation: " + match[1]);
}

const areasBlock = workspaceSource.match(/const areas = \[[\s\S]*?\n\];/i)?.[0] ?? "";
for (const match of areasBlock.matchAll(/(?:nameKey|detailKey):\s*"([^"]+)"/g)) {
  assert.ok(enSet.has(match[1]), "Missing media area translation: " + match[1]);
}

const nativeResourceFiles = [
  "strings.xml",
  "strings_pip.xml",
  "autosync_strings.xml",
  "autosync_toast_strings.xml",
  "strings_mdblist.xml",
  "strings_party.xml",
  "strings_ratings.xml",
  "strings_servers.xml",
];

function parseNativeStrings(xml, file) {
  const values = new Map();
  const matcher = /<string\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
  for (const match of xml.matchAll(matcher)) {
    assert.ok(!values.has(match[1]), file + " contains duplicate resource key " + match[1]);
    values.set(match[1], match[2].trim());
  }
  return values;
}

function formatArguments(value) {
  return [...value.matchAll(/%(\d+\$)?[0-9.]*[a-zA-Z]/g)]
    .map((match) => match[0])
    .sort();
}

let nativeBaseKeyCount = 0;
for (const file of nativeResourceFiles) {
  const [english, czech] = await Promise.all([
    read("../composeApp/src/commonMain/composeResources/values/" + file),
    read("../composeApp/src/commonMain/composeResources/values-cs/" + file),
  ]);
  const enStrings = parseNativeStrings(english, "values/" + file);
  const csStrings = parseNativeStrings(czech, "values-cs/" + file);

  for (const [key, englishValue] of enStrings) {
    assert.ok(csStrings.has(key), "Czech native resource is missing " + file + ":" + key);
    assert.deepEqual(
      formatArguments(csStrings.get(key)),
      formatArguments(englishValue),
      "Czech translation changed format arguments for " + file + ":" + key,
    );
  }
  nativeBaseKeyCount += enStrings.size;
}

const appleStringPairs = [
  [
    "../iosApp/iosApp/en.lproj/Localizable.strings",
    "../iosApp/iosApp/cs.lproj/Localizable.strings",
    "iOS app",
  ],
  [
    "../iosApp/iosApp/en.lproj/InfoPlist.strings",
    "../iosApp/iosApp/cs.lproj/InfoPlist.strings",
    "iOS InfoPlist",
  ],
  [
    "../iosApp/DownloadsWidgetExtension/en.lproj/Localizable.strings",
    "../iosApp/DownloadsWidgetExtension/cs.lproj/Localizable.strings",
    "iOS downloads widget",
  ],
];

function parseAppleStrings(source, file) {
  const values = new Map();
  const matcher = /^\s*"([^"]+)"\s*=\s*"((?:\\.|[^"\\])*)";\s*$/gm;
  for (const match of source.matchAll(matcher)) {
    assert.ok(!values.has(match[1]), file + " contains duplicate key " + match[1]);
    values.set(match[1], match[2].replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
  }
  return values;
}

function printfArguments(value) {
  return [...value.matchAll(/%(?:\d+\$)?[0-9.+-]*[@diuoxXfFeEgGcCsSp]/g)]
    .map((match) => match[0])
    .sort();
}

const androidEn = parseNativeStrings(
  await read("../composeApp/src/androidMain/res/values/strings.xml"),
  "androidMain values",
);
const androidCs = parseNativeStrings(
  await read("../composeApp/src/androidMain/res/values-cs/strings.xml"),
  "androidMain values-cs",
);
for (const [key, englishValue] of androidEn) {
  assert.ok(androidCs.has(key), "Android Czech resource is missing " + key);
  assert.deepEqual(
    formatArguments(androidCs.get(key)),
    formatArguments(englishValue),
    "Android Czech resource changed format arguments for " + key,
  );
}

const appleBundles = new Map();
for (const [englishPath, czechPath, label] of appleStringPairs) {
  const [englishSource, czechSource] = await Promise.all([read(englishPath), read(czechPath)]);
  const enStrings = parseAppleStrings(englishSource, englishPath);
  const csStrings = parseAppleStrings(czechSource, czechPath);
  for (const [key, englishValue] of enStrings) {
    assert.ok(csStrings.has(key), label + " is missing Czech key " + key);
    assert.deepEqual(
      printfArguments(csStrings.get(key)),
      printfArguments(englishValue),
      label + " changed format arguments for " + key,
    );
  }
  appleBundles.set(label, { english: enStrings, czech: csStrings });
}

const iosContentView = await read("../iosApp/iosApp/ContentView.swift");
const iosLocalizable = appleBundles.get("iOS app").english;
for (const match of iosContentView.matchAll(/NSLocalizedString\("([^"]+)"/g)) {
  assert.ok(iosLocalizable.has(match[1]), "iOS app is missing Localizable.strings key " + match[1]);
}
const iosWidget = await read("../iosApp/DownloadsWidgetExtension/DownloadsLiveActivityWidget.swift");
const widgetLocalizable = appleBundles.get("iOS downloads widget").english;
for (const match of iosWidget.matchAll(/NSLocalizedString\("([^"]+)"/g)) {
  assert.ok(widgetLocalizable.has(match[1]), "iOS widget is missing Localizable.strings key " + match[1]);
}
const iosInfo = await read("../iosApp/iosApp/Info.plist");
assert.match(iosInfo, /<string>cs<\/string>/, "The iOS app must declare Czech as a supported locale.");
const layout = await read("app/layout.tsx");
assert.match(layout, /<html lang=\{locale\} data-theme=\{theme\}>/, "Document language and theme must follow the saved preferences.");
assert.match(layout, /LocaleProvider initialLocale=\{locale\}/, "The selected locale must be provided to the app.");
assert.match(dictionarySource, /nmctv_locale=/, "The language preference must persist in a cookie.");
const themeSource = await read("src/lib/theme.tsx");
assert.match(layout, /ThemeProvider initialTheme=\{theme\}/, "The saved theme must be provided on the first render.");
assert.match(themeSource, /nmctv_theme=/, "The appearance preference must persist in a cookie.");
assert.match(themeSource, /aria-pressed=\{theme === "light"\}/, "The light theme state must be announced to assistive technology.");
assert.match(themeSource, /aria-pressed=\{theme === "dark"\}/, "The dark theme state must be announced to assistive technology.");
assert.match(dictionarySource, /aria-pressed=\{locale === "en"\}/, "The active language must be announced to assistive technology.");

const themeStyles = await read("app/globals.css");
assert.match(
  themeStyles,
  /:root\\[data-theme="light"\\]\\s*\\{[\\s\\S]*?--bg:\\s*#f4f5f7/,
  "The light theme must define a complete page background palette.",
);
assert.match(themeStyles, /--bg:\\s*#08090b/, "The dark theme must keep its dark page background.");
assert.match(themeSource, /meta\\[name="theme-color"\\]/, "Changing the theme must update the browser theme color.");
assert.match(layout, /generateViewport/, "The initial browser theme color must follow the saved theme.");

for (const path of [
  "app/page.tsx",
  "app/login/auth-form.tsx",
  "app/workspace/workspace-client.tsx",
]) {
  const source = await read(path);
  assert.match(source, /<LanguageSwitcher\\s*\\/>/, path + " must expose the language switcher.");
  assert.match(source, /<ThemeSwitcher\\s*\\/>/, path + " must expose the theme switcher.");
}

process.stdout.write(
  "NMCTV locale tests passed: " + enKeys.length + " matching English/Czech keys, " +
  referenced.size + " UI references, " + nativeBaseKeyCount +
  " common Compose resources plus Android and iOS EN/CZ resources.\n",
);
