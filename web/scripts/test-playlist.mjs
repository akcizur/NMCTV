import assert from "node:assert/strict";
import { parseM3UPlaylist, parseM3UPlaylistDocument, buildXtreamApiUrl, buildXtreamXmltvUrl, buildXtreamSeriesInfoUrl, parseXtreamLiveStreams, parseXtreamCatalogue, parseXtreamCategories, parseXtreamSeriesEpisodes } from "../src/lib/playlist.ts";
import { parseXmltv } from "../src/lib/xmltv.ts";
import { isPublicIpAddress, isValidProviderByteRange } from "../src/lib/provider-fetch.ts";
import { isHlsMimeType, isHlsPlaylistUrl, rewriteHlsPlaylist } from "../src/lib/hls-playlist.ts";
import { detectMediaStreamType, needsMediaStreamTypeProbe } from "../src/lib/stream-type.ts";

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

assert.equal(isValidProviderByteRange("bytes=0-512"), true);
assert.equal(isValidProviderByteRange("bytes=512-"), true);
assert.equal(isValidProviderByteRange("bytes=-512"), true);
assert.equal(isValidProviderByteRange("bytes=512-511"), false);
assert.equal(isValidProviderByteRange("bytes=0-1,4-5"), false);
assert.equal(isValidProviderByteRange("bytes=--1"), false);
assert.equal(isValidProviderByteRange("items=0-10"), false);
assert.equal(isValidProviderByteRange("bytes=999999999999999999-"), false);

assert.equal(isHlsPlaylistUrl("https://media.example.test/live/index.m3u8?auth=opaque"), true);
assert.equal(isHlsPlaylistUrl("https://media.example.test/movie.mp4"), false);
assert.equal(isHlsMimeType("application/vnd.apple.mpegurl; charset=utf-8"), true);
assert.equal(isHlsMimeType("video/mp2t"), false);

assert.equal(detectMediaStreamType("https://cdn.example.test/live/index.m3u8?auth=x"), "hls");
assert.equal(detectMediaStreamType("https://cdn.example.test/live/channel.ts?auth=x"), "mpegts");
assert.equal(detectMediaStreamType("https://cdn.example.test/archive/video.m2ts"), "mpegts");
assert.equal(detectMediaStreamType("https://cdn.example.test/movie.flv"), "mpegts");
assert.equal(detectMediaStreamType("https://cdn.example.test/movie.mp4"), "file");
assert.equal(detectMediaStreamType("https://cdn.example.test/live/stream?id=7", "application/vnd.apple.mpegurl"), "hls");
assert.equal(detectMediaStreamType("https://cdn.example.test/live/stream?id=7", "video/mp2t"), "mpegts");
assert.equal(detectMediaStreamType("https://cdn.example.test/live/stream?id=7", "video/mp4"), "file");
assert.equal(needsMediaStreamTypeProbe("https://cdn.example.test/live/stream?id=7"), true);
assert.equal(needsMediaStreamTypeProbe("https://cdn.example.test/live/channel.m3u8?id=7"), false);
assert.equal(needsMediaStreamTypeProbe("https://cdn.example.test/movie.mp4"), false);
assert.equal(detectMediaStreamType("javascript:alert(1)"), "file");

const hlsPlaylist = [
  "#EXTM3U",
  "#EXT-X-VERSION:7",
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English",URI="audio/en.m3u8"',
  "#EXT-X-STREAM-INF:BANDWIDTH=2200000",
  "video/1080p.m3u8",
  '#EXT-X-KEY:METHOD=AES-128,URI="../keys/key.bin"',
  '#EXT-X-MAP:URI="../init.mp4"',
  "segment-0001.m4s",
  '#EXT-X-SESSION-KEY:METHOD=AES-128,URI="https://cdn.example.test/keys/session.key?sig=secret"',
  "#EXT-X-ENDLIST",
].join("\n");
const rewrittenHlsUrls = [];
const rewrittenHls = rewriteHlsPlaylist(
  hlsPlaylist,
  "https://provider.example.test/hls/master.m3u8?session=hidden",
  (url) => {
    rewrittenHlsUrls.push(url);
    return "/api/playback/stream?token=opaque";
  },
);
assert.equal(rewrittenHlsUrls.length, 6);
assert.ok(rewrittenHlsUrls.includes("https://provider.example.test/hls/audio/en.m3u8"));
assert.ok(rewrittenHlsUrls.includes("https://provider.example.test/hls/video/1080p.m3u8"));
assert.ok(rewrittenHlsUrls.includes("https://provider.example.test/keys/key.bin"));
assert.ok(rewrittenHlsUrls.includes("https://provider.example.test/init.mp4"));
assert.ok(rewrittenHlsUrls.includes("https://provider.example.test/hls/segment-0001.m4s"));
assert.ok(rewrittenHlsUrls.includes("https://cdn.example.test/keys/session.key?sig=secret"));
assert.equal((rewrittenHls.match(/\/api\/playback\/stream/g) ?? []).length, 6);
assert.ok(!rewrittenHls.includes("provider.example.test"));
assert.ok(!rewrittenHls.includes("sig=secret"));
assert.throws(
  () => rewriteHlsPlaylist("#EXTM3U\njavascript:alert(1)", "https://provider.example.test/master.m3u8", () => "/proxy"),
  /unsupported resource URI/i,
);
assert.throws(
  () => rewriteHlsPlaylist("not a manifest", "https://provider.example.test/master.m3u8", () => "/proxy"),
  /valid HLS playlist/i,
);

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


const vodCategories = parseXtreamCategories(JSON.stringify([
  { category_id: "10", category_name: "Drama" },
  { category_id: 20, category_name: "Documentary" },
]));
assert.equal(vodCategories.get("10"), "Drama");
assert.equal(vodCategories.get("20"), "Documentary");

const parsedMovies = parseXtreamCatalogue(JSON.stringify([
  {
    stream_id: 301,
    name: "The Example",
    category_id: "10",
    stream_icon: "https://cdn.example.test/posters/example.jpg",
    plot: "A test story.",
    year: "2024",
    rating: "8.5",
    container_extension: "mkv",
  },
  { stream_id: 301, name: "Duplicate movie" },
  { stream_id: "301/../../admin", name: "Invalid ID" },
]), xtreamSecrets, "movie", vodCategories);
assert.equal(parsedMovies.length, 1, "Movie IDs must be unique and safe for provider paths.");
assert.equal(parsedMovies[0].externalId, "301");
assert.equal(parsedMovies[0].mediaType, "movie");
assert.equal(parsedMovies[0].title, "The Example");
assert.equal(parsedMovies[0].categoryName, "Drama");
assert.equal(parsedMovies[0].releaseYear, 2024);
assert.equal(parsedMovies[0].rating, 8.5);
assert.equal(parsedMovies[0].overview, "A test story.");
assert.equal(parsedMovies[0].posterUrl, "https://cdn.example.test/posters/example.jpg");
const movieStream = new URL(parsedMovies[0].streamUrl);
assert.equal(movieStream.pathname, "/portal/movie/test%20user/p%40ss%2Fword/301.mkv");
assert.equal(movieStream.search, "");

const parsedSeries = parseXtreamCatalogue(JSON.stringify([
  {
    series_id: 901,
    name: "Example Series",
    category_id: "20",
    cover: "https://cdn.example.test/posters/series.jpg",
    plot: "A series synopsis.",
    releaseDate: "2022-10-01",
    rating: "7.25",
  },
]), xtreamSecrets, "series", vodCategories);
assert.equal(parsedSeries.length, 1);
assert.equal(parsedSeries[0].mediaType, "series");
assert.equal(parsedSeries[0].categoryName, "Documentary");
assert.equal(parsedSeries[0].releaseYear, 2022);
assert.equal(parsedSeries[0].rating, 7.25);
assert.equal(parsedSeries[0].streamUrl, null, "A series record must not invent a direct stream URL.");
assert.equal(parsedSeries[0].posterUrl, "https://cdn.example.test/posters/series.jpg");

assert.equal(
  parseXtreamCatalogue(JSON.stringify([{ stream_id: 302, name: "Unsafe poster", stream_icon: "javascript:alert(1)" }]), xtreamSecrets, "movie")[0].posterUrl,
  null,
);
assert.throws(() => parseXtreamCatalogue("not json", xtreamSecrets, "movie"), /invalid catalogue JSON/i);

const seriesInfoUrl = new URL(buildXtreamSeriesInfoUrl(
  xtreamSecrets.serverUrl,
  xtreamSecrets.username,
  xtreamSecrets.password,
  "901",
));
assert.equal(seriesInfoUrl.pathname, "/portal/player_api.php");
assert.equal(seriesInfoUrl.searchParams.get("action"), "get_series_info");
assert.equal(seriesInfoUrl.searchParams.get("series_id"), "901");
assert.throws(
  () => buildXtreamSeriesInfoUrl(xtreamSecrets.serverUrl, xtreamSecrets.username, xtreamSecrets.password, "../901"),
  /invalid/i,
);

const parsedEpisodes = parseXtreamSeriesEpisodes(JSON.stringify({
  seasons: [
    { season_number: 1, name: "Season One" },
    { season_number: 0, name: "Specials" },
  ],
  episodes: {
    "1": [
      {
        id: 1201,
        episode_num: 2,
        title: "Second Episode",
        container_extension: "mkv",
        info: {
          duration_secs: 2700,
          plot: "The second test episode.",
          movie_image: "https://cdn.example.test/episodes/second.jpg",
          rating: "8.1",
        },
      },
      {
        id: 1200,
        episode_num: 1,
        title: "Pilot",
        container_extension: "mp4",
        info: { duration: "00:42:13", plot: "The pilot." },
      },
    ],
    "0": [
      { id: 1199, episode_num: 0, title: "Special", container_extension: "mp4" },
    ],
  },
}), xtreamSecrets);
assert.equal(parsedEpisodes.length, 3);
assert.equal(parsedEpisodes[0].externalId, "1199", "Episodes must be ordered by season and episode number.");
assert.equal(parsedEpisodes[0].seasonName, "Specials");
assert.equal(parsedEpisodes[1].title, "Pilot");
assert.equal(parsedEpisodes[1].durationSeconds, 2533);
assert.equal(parsedEpisodes[2].seasonNumber, 1);
assert.equal(parsedEpisodes[2].episodeNumber, 2);
assert.equal(parsedEpisodes[2].seasonName, "Season One");
assert.equal(parsedEpisodes[2].durationSeconds, 2700);
assert.equal(parsedEpisodes[2].rating, 8.1);
assert.equal(parsedEpisodes[2].overview, "The second test episode.");
assert.equal(parsedEpisodes[2].posterUrl, "https://cdn.example.test/episodes/second.jpg");
const episodeStream = new URL(parsedEpisodes[2].streamUrl);
assert.equal(episodeStream.pathname, "/portal/series/test%20user/p%40ss%2Fword/1201.mkv");
assert.equal(episodeStream.search, "");

const duplicateEpisodes = parseXtreamSeriesEpisodes(JSON.stringify({
  episodes: {
    "1": [
      { id: 77, episode_num: 1, title: "One" },
      { id: 77, episode_num: 2, title: "Duplicate ID" },
      { id: "77/../../admin", episode_num: 3, title: "Invalid ID" },
    ],
  },
}), xtreamSecrets);
assert.equal(duplicateEpisodes.length, 1, "Episode stream IDs must be unique and safe.");
assert.equal(
  parseXtreamSeriesEpisodes(JSON.stringify({ seasons: [], episodes: {} }), xtreamSecrets).length,
  0,
  "A valid series with no published episodes must be accepted.",
);
assert.throws(
  () => parseXtreamSeriesEpisodes(JSON.stringify({ episodes: [] }), xtreamSecrets),
  /episode catalogue/i,
);

process.stdout.write("NMCTV media parser and provider-address tests passed.\n");
