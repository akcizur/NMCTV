import assert from "node:assert/strict";
import { parseM3UPlaylist, parseM3UPlaylistDocument, buildXtreamApiUrl, buildXtreamXmltvUrl, parseXtreamLiveStreams } from "../src/lib/playlist.ts";
import { parseXmltv } from "../src/lib/xmltv.ts";
import { isPublicIpAddress } from "../src/lib/provider-fetch.ts";

const m3u = [
  '#EXTM3U url-tvg="https://guide.example.test/xmltv.xml"',
  '#EXTINF:-1 tvg-id="news.one" tvg-name="News, International" group-title="News",News International',
  "https://streams.example.test/news.m3u8?token=private",
  '#EXTINF:-1 group-title="Sport" tvg-name="Sport One",Sport One',
  "https://streams.example.test/sport.ts",
  '#EXTINF:-1 group-title="Sport",Ignored data URI',
  "data:video/mp2t;base64,AAAA",
].join("\r\n");

const parsedM3U = parseM3UPlaylist(m3u);
assert.equal(parsedM3U.length, 2);
assert.equal(parsedM3U[0].title, "News International");
assert.equal(parsedM3U[0].groupTitle, "News");
assert.equal(parsedM3U[0].tvgId, "news.one");
assert.equal(parsedM3U[1].title, "Sport One");
const m3uDocument = parseM3UPlaylistDocument(m3u);
assert.equal(m3uDocument.epgUrl, "https://guide.example.test/xmltv.xml");
assert.equal(m3uDocument.channels[0].tvgId, "news.one");
assert.ok(!parsedM3U.some((channel) => channel.streamUrl.startsWith("data:")));

const xtreamSecrets = {
  serverUrl: "https://provider.example.test:8080/portal",
  username: "test user",
  password: "p@ss/word",
};
const apiUrl = new URL(buildXtreamApiUrl(
  xtreamSecrets.serverUrl,
  xtreamSecrets.username,
  xtreamSecrets.password,
  "get_live_streams",
));
assert.equal(apiUrl.pathname, "/portal/player_api.php");
assert.equal(apiUrl.searchParams.get("username"), xtreamSecrets.username);
assert.equal(apiUrl.searchParams.get("password"), xtreamSecrets.password);
assert.equal(apiUrl.searchParams.get("action"), "get_live_streams");
const xmltvUrl = new URL(buildXtreamXmltvUrl(
  xtreamSecrets.serverUrl,
  xtreamSecrets.username,
  xtreamSecrets.password,
));
assert.equal(xmltvUrl.pathname, "/portal/xmltv.php");
assert.equal(xmltvUrl.searchParams.get("username"), xtreamSecrets.username);
assert.equal(xmltvUrl.searchParams.get("password"), xtreamSecrets.password);

const parsedXtream = parseXtreamLiveStreams(JSON.stringify([
  { stream_id: 101, name: "Channel One", category_name: "News", epg_channel_id: "news.one", container_extension: "m3u8" },
  { stream_id: 102, name: "Channel Two", category_id: "sport", container_extension: "ts" },
  { stream_id: 101, name: "Duplicate channel" },
]), xtreamSecrets);
assert.equal(parsedXtream.length, 2);
assert.equal(parsedXtream[0].title, "Channel One");
assert.equal(parsedXtream[0].groupTitle, "News");
assert.equal(parsedXtream[0].tvgId, "news.one");
assert.match(parsedXtream[0].streamUrl, /\/live\/test%20user\/p%40ss%2Fword\/101\.m3u8$/);
assert.equal(parsedXtream[1].groupTitle, "sport");

assert.equal(isPublicIpAddress("8.8.8.8"), true);
assert.equal(isPublicIpAddress("1.1.1.1"), true);
assert.equal(isPublicIpAddress("127.0.0.1"), false);
assert.equal(isPublicIpAddress("10.0.0.1"), false);
assert.equal(isPublicIpAddress("172.16.0.1"), false);
assert.equal(isPublicIpAddress("192.168.1.1"), false);
assert.equal(isPublicIpAddress("169.254.169.254"), false);
assert.equal(isPublicIpAddress("::1"), false);
assert.equal(isPublicIpAddress("fc00::1"), false);
assert.equal(isPublicIpAddress("fe80::1"), false);
assert.equal(isPublicIpAddress("2001:4860:4860::8888"), true);

assert.throws(() => parseM3UPlaylist("#EXTM3U\n#EXTINF:-1,Invalid\ndata:video/mp2t,AAAA"), /No supported/);
assert.throws(() => parseXtreamLiveStreams("not json", xtreamSecrets), /invalid JSON/);

const xmltv = `<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <channel id="news.one"><display-name>News &amp; More</display-name></channel>
  <programme start="20261129120000 +0100" stop="20261129130000 +0100" channel="news.one">
    <title lang="en">Lunch &amp; Live</title>
    <desc>News &#8212; live from the studio.</desc>
    <category>News</category>
  </programme>
  <programme start="20261129130000 +0100" stop="20261129140000 +0100" channel="news.one">
    <title>Afternoon report</title>
  </programme>
</tv>`;
const parsedXmltv = parseXmltv(xmltv);
assert.equal(parsedXmltv.length, 2);
assert.equal(parsedXmltv[0].channelId, "news.one");
assert.equal(parsedXmltv[0].title, "Lunch & Live");
assert.equal(parsedXmltv[0].description, "News — live from the studio.");
assert.equal(parsedXmltv[0].category, "News");
assert.equal(parsedXmltv[0].startsAt, "2026-11-29T11:00:00.000Z");
assert.equal(parsedXmltv[0].endsAt, "2026-11-29T12:00:00.000Z");
assert.throws(() => parseXmltv("<!DOCTYPE tv [<!ENTITY x SYSTEM 'file:///etc/passwd'>]><tv/>"), /DTD or entity/);
assert.throws(() => parseXmltv("<tv><programme channel='x' start='20261129120000 +0000' stop='20261129130000 +0000'><title>One</title></programme><programme channel='x' start='20261129130000 +0000' stop='20261129140000 +0000'><title>Two</title></programme></tv>", { maxProgrammes: 1 }), /programme import limit/);

process.stdout.write("NMCTV media parser and provider-address tests passed.\n");
