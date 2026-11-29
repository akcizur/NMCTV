import assert from "node:assert/strict";
import { parseM3UPlaylist, buildXtreamApiUrl, parseXtreamLiveStreams } from "../src/lib/playlist.ts";
import { isPublicIpAddress } from "../src/lib/provider-fetch.ts";

const m3u = [
  "#EXTM3U",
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
assert.equal(parsedM3U[1].title, "Sport One");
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

const parsedXtream = parseXtreamLiveStreams(JSON.stringify([
  { stream_id: 101, name: "Channel One", category_name: "News", container_extension: "m3u8" },
  { stream_id: 102, name: "Channel Two", category_id: "sport", container_extension: "ts" },
  { stream_id: 101, name: "Duplicate channel" },
]), xtreamSecrets);
assert.equal(parsedXtream.length, 2);
assert.equal(parsedXtream[0].title, "Channel One");
assert.equal(parsedXtream[0].groupTitle, "News");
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

process.stdout.write("NMCTV media parser and provider-address tests passed.\n");
