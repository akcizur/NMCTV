import assert from "node:assert/strict";
import { createCipheriv, randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { Pool } from "pg";

const port = process.env.SMOKE_PORT || "3100";
const baseUrl = "http://127.0.0.1:" + port;
const database = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});

const server = spawn(
  process.execPath,
  [".next/standalone/server.js"],
  {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "production", PORT: port, HOSTNAME: "127.0.0.1" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let serverLog = "";
server.stdout.on("data", (chunk) => { serverLog = (serverLog + chunk.toString()).slice(-8000); });
server.stderr.on("data", (chunk) => { serverLog = (serverLog + chunk.toString()).slice(-8000); });

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForServer() {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error("Next.js server exited early.\n" + serverLog);
    }
    try {
      const response = await fetch(baseUrl + "/api/health");
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await delay(300);
  }
  throw new Error("Next.js server did not become ready.\n" + serverLog);
}

function sessionCookie(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""];
  const header = values.find((value) => value.startsWith("nmctv_session="));
  assert.ok(header, "Expected the server to issue an NMCTV session cookie.");
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  assert.match(header, /Secure/i);
  return header.split(";")[0];
}

async function requestJson(path, method, payload, cookie) {
  return fetch(baseUrl + path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
}

async function postJson(path, payload, cookie) {
  return requestJson(path, "POST", payload, cookie);
}


function encryptPlaybackSecret(value) {
  const key = Buffer.from(process.env.NMCTV_SECRETS_KEY || "", "base64");
  assert.equal(key.length, 32, "Playback smoke tests require the configured 32-byte encryption key.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

async function assertCiphertext(sourceId, marker) {
  const result = await database.query(
    "SELECT ciphertext FROM media_source_secrets WHERE media_source_id = $1",
    [sourceId],
  );
  assert.equal(result.rows.length, 1, "The provider secret must be stored.");
  assert.match(result.rows[0].ciphertext, /^v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
  assert.ok(!result.rows[0].ciphertext.includes(marker), "Plaintext provider credentials must not be stored.");
}

try {
  assert.ok(process.env.NMCTV_SECRETS_KEY, "The CI media source encryption key must be configured.");
  await waitForServer();

  const guestWorkspace = await fetch(baseUrl + "/workspace", { redirect: "manual" });
  assert.ok([307, 308].includes(guestWorkspace.status), "Guests must be redirected away from the workspace.");
  assert.match(guestWorkspace.headers.get("location") || "", /\/login/);

  const guestSources = await fetch(baseUrl + "/api/sources");
  assert.equal(guestSources.status, 401, "Source metadata must require authentication.");
  const guestChannels = await fetch(baseUrl + "/api/channels");
  assert.equal(guestChannels.status, 401, "Channel metadata must require authentication.");
  const guestGuide = await fetch(baseUrl + "/api/guide");
  assert.equal(guestGuide.status, 401, "The programme guide must require authentication.");
  const guestCatalogue = await fetch(baseUrl + "/api/catalogue?type=movie");
  assert.equal(guestCatalogue.status, 401, "The media catalogue must require authentication.");
  const guestLibrary = await fetch(baseUrl + "/api/library");
  assert.equal(guestLibrary.status, 401, "The personal library must require authentication.");
  const guestEpisodes = await fetch(baseUrl + "/api/catalogue/00000000-0000-4000-8000-000000000001/episodes");
  assert.equal(guestEpisodes.status, 401, "Series episodes must require authentication.");
  const guestProgressList = await fetch(baseUrl + "/api/watch-progress");
  assert.equal(guestProgressList.status, 401, "Continue Watching must require authentication.");
  const guestProgressDetail = await fetch(baseUrl + "/api/watch-progress/00000000-0000-4000-8000-000000000001");
  assert.equal(guestProgressDetail.status, 401, "Playback progress details must require authentication.");
  const guestPlaybackSession = await postJson("/api/playback/session", { kind: "media", id: "00000000-0000-4000-8000-000000000001" });
  assert.equal(guestPlaybackSession.status, 401, "Playback sessions must require authentication.");
  const guestPlaybackStream = await fetch(baseUrl + "/api/playback/stream?token=invalid");
  assert.equal(guestPlaybackStream.status, 401, "Playback streams must require authentication.");

  const email = "ci-" + randomUUID() + "@example.test";
  const password = "NMCTV-CI-Strong-Password-2026!";
  const registration = await postJson("/api/auth/register", {
    displayName: "CI Account",
    email,
    password,
  });
  assert.equal(registration.status, 201, "Registration must create an account.");
  const firstCookie = sessionCookie(registration);

  const authenticated = await fetch(baseUrl + "/api/auth/me", {
    headers: { cookie: firstCookie },
  });
  assert.equal(authenticated.status, 200, "The new session must authenticate.");
  const authData = await authenticated.json();
  assert.equal(authData.user.email, email);

  const protectedWorkspace = await fetch(baseUrl + "/workspace", {
    headers: { cookie: firstCookie },
  });
  assert.equal(protectedWorkspace.status, 200, "An authenticated session must open the workspace.");

  const emptySources = await fetch(baseUrl + "/api/sources", {
    headers: { cookie: firstCookie },
  });
  assert.equal(emptySources.status, 200);
  assert.deepEqual((await emptySources.json()).sources, []);

  const m3uMarker = "m3u-ci-secret-marker";
  const m3uResponse = await postJson("/api/sources", {
    providerKey: "m3u",
    displayName: "CI M3U source",
    url: "https://playlist.example.test/list.m3u?token=" + m3uMarker,
  }, firstCookie);
  assert.equal(m3uResponse.status, 201, "M3U source must be saved.");
  const m3uBody = await m3uResponse.json();
  assert.equal(m3uBody.source.providerKey, "m3u");
  assert.ok(!JSON.stringify(m3uBody).includes(m3uMarker), "M3U credentials must never be returned.");
  await assertCiphertext(m3uBody.source.id, m3uMarker);

  const emptyGuide = await fetch(baseUrl + "/api/guide", {
    headers: { cookie: firstCookie },
  });
  assert.equal(emptyGuide.status, 200);
  assert.deepEqual((await emptyGuide.json()).programmes, []);

  const m3uProgrammeStart = new Date(Date.now() - 15 * 60 * 1000);
  const m3uProgrammeEnd = new Date(Date.now() + 45 * 60 * 1000);
  await database.query(
    "INSERT INTO media_source_channels (source_id, external_id, title, group_title, tvg_id, stream_url_ciphertext) " +
    "VALUES ($1, $2, $3, $4, $5, $6)",
    [m3uBody.source.id, "ci-news-external", "CI News", "News", "ci.news", "test-ciphertext"],
  );
  await database.query(
    "INSERT INTO media_source_programmes (source_id, epg_channel_id, title, description, category, starts_at, ends_at) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [m3uBody.source.id, "ci.news", "CI Live Bulletin", "Smoke test programme", "News", m3uProgrammeStart, m3uProgrammeEnd],
  );
  const guideResponse = await fetch(baseUrl + "/api/guide", {
    headers: { cookie: firstCookie },
  });
  assert.equal(guideResponse.status, 200);
  const guideBody = await guideResponse.json();
  assert.equal(guideBody.programmes.length, 1);
  assert.equal(guideBody.programmes[0].channelTitle, "CI News");
  assert.equal(guideBody.programmes[0].title, "CI Live Bulletin");
  const channelsPage = await fetch(baseUrl + "/api/channels?limit=1&offset=0", {
    headers: { cookie: firstCookie },
  });
  assert.equal(channelsPage.status, 200);
  const channelsPageBody = await channelsPage.json();
  assert.equal(channelsPageBody.total, 1, "Channel API must return the full filtered result count.");
  assert.equal(channelsPageBody.limit, 1);
  assert.equal(channelsPageBody.offset, 0);
  assert.equal(channelsPageBody.channels.length, 1);
  assert.equal(channelsPageBody.channels[0].title, "CI News");
  assert.equal(channelsPageBody.channels[0].sourceName, "CI M3U source");
  assert.ok(!JSON.stringify(channelsPageBody).includes("test-ciphertext"), "Channel API must not expose stream URL ciphertext.");

  const sourceSearch = await fetch(baseUrl + "/api/channels?limit=10&q=CI%20M3U%20source", {
    headers: { cookie: firstCookie },
  });
  assert.equal(sourceSearch.status, 200);
  const sourceSearchBody = await sourceSearch.json();
  assert.equal(sourceSearchBody.total, 1, "Server-side search must include source names.");
  assert.equal(sourceSearchBody.channels[0].sourceName, "CI M3U source");

  const emptySearch = await fetch(baseUrl + "/api/channels?limit=10&q=no-such-channel", {
    headers: { cookie: firstCookie },
  });
  assert.equal(emptySearch.status, 200);
  const emptySearchBody = await emptySearch.json();
  assert.equal(emptySearchBody.total, 0);
  assert.deepEqual(emptySearchBody.channels, []);

  const blockedSourceResponse = await postJson("/api/sources", {
    providerKey: "m3u",
    displayName: "CI blocked private source",
    url: "http://127.0.0.1:8080/playlist.m3u",
  }, firstCookie);
  assert.equal(blockedSourceResponse.status, 201);
  const blockedSource = await blockedSourceResponse.json();
  const blockedSync = await postJson(
    "/api/sources/" + blockedSource.source.id + "/sync",
    {},
    firstCookie,
  );
  assert.equal(blockedSync.status, 422, "A private IP source must be rejected before connecting.");
  assert.match((await blockedSync.json()).error, /non-public|publicly routable/i);

  const throttledSync = await postJson(
    "/api/sources/" + blockedSource.source.id + "/sync",
    {},
    firstCookie,
  );
  assert.equal(throttledSync.status, 429, "Repeated sync attempts must be throttled.");

  const blockedStatus = await database.query(
    "SELECT last_sync_status FROM media_sources WHERE id = $1",
    [blockedSource.source.id],
  );
  assert.equal(blockedStatus.rows[0].last_sync_status, "failed");

  const paused = await requestJson(
    "/api/sources/" + m3uBody.source.id,
    "PATCH",
    { enabled: false },
    firstCookie,
  );
  assert.equal(paused.status, 200);
  assert.equal((await paused.json()).source.enabled, false);

  const xtreamMarker = "xtream-ci-password-marker";
  const xtreamResponse = await postJson("/api/sources", {
    providerKey: "xtream",
    displayName: "CI Xtream source",
    serverUrl: "https://xtream.example.test:8080",
    username: "ci-private-user",
    password: xtreamMarker,
  }, firstCookie);
  assert.equal(xtreamResponse.status, 201, "Xtream source must be saved.");
  const xtreamBody = await xtreamResponse.json();
  assert.equal(xtreamBody.source.providerKey, "xtream");
  assert.ok(!JSON.stringify(xtreamBody).includes("ci-private-user"));
  assert.ok(!JSON.stringify(xtreamBody).includes(xtreamMarker));
  await assertCiphertext(xtreamBody.source.id, xtreamMarker);

  const xtreamMovie = await database.query(
    "INSERT INTO media_items " +
    "(source_id, provider_key, external_id, media_type, title, metadata, category_name, poster_url, overview, release_year, rating, is_available, last_seen_at) " +
    "VALUES ($1, 'xtream', '801', 'movie', $2, '{}'::jsonb, $3, $4, $5, 2021, 8.4, true, now()) RETURNING id",
    [
      xtreamBody.source.id,
      "CI Catalogue Movie",
      "Drama",
      "https://cdn.example.test/ci-movie.jpg",
      "Catalogue smoke-test synopsis",
    ],
  );
  const xtreamMovieId = xtreamMovie.rows[0].id;
  await database.query(
    "INSERT INTO media_item_secrets (media_item_id, ciphertext) VALUES ($1, $2)",
    [xtreamMovieId, encryptPlaybackSecret({ url: "https://cdn.example.test/video.m3u8?auth=CI_MOVIE_STREAM_SECRET" })],
  );

  const catalogueResponse = await fetch(baseUrl + "/api/catalogue?type=movie&limit=10", {
    headers: { cookie: firstCookie },
  });
  assert.equal(catalogueResponse.status, 200);
  const catalogueBody = await catalogueResponse.json();
  assert.equal(catalogueBody.total, 1);
  assert.equal(catalogueBody.items.length, 1);
  assert.equal(catalogueBody.items[0].title, "CI Catalogue Movie");
  assert.equal(catalogueBody.items[0].categoryName, "Drama");
  assert.equal(catalogueBody.items[0].inLibrary, false);
  assert.equal(catalogueBody.items[0].isAvailable, true);
  assert.ok(!JSON.stringify(catalogueBody).includes("CI_PRIVATE_STREAM_CIPHERTEXT"));
  assert.ok(!JSON.stringify(catalogueBody).includes(xtreamMarker), "Catalogue responses must not expose provider passwords.");

  const catalogueSearch = await fetch(baseUrl + "/api/catalogue?type=movie&q=CI%20Catalogue%20Movie", {
    headers: { cookie: firstCookie },
  });
  assert.equal(catalogueSearch.status, 200);
  assert.equal((await catalogueSearch.json()).total, 1);

  const seriesCatalogue = await fetch(baseUrl + "/api/catalogue?type=series", {
    headers: { cookie: firstCookie },
  });
  assert.equal(seriesCatalogue.status, 200);
  assert.equal((await seriesCatalogue.json()).total, 0);

  const xtreamSeries = await database.query(
    "INSERT INTO media_items " +
    "(source_id, provider_key, external_id, media_type, title, metadata, category_name, poster_url, overview, release_year, rating, is_available, last_seen_at) " +
    "VALUES ($1, 'xtream', '901', 'series', $2, '{}'::jsonb, $3, $4, $5, 2022, 8.2, true, now()) RETURNING id",
    [
      xtreamBody.source.id,
      "CI Catalogue Series",
      "Drama",
      "https://cdn.example.test/ci-series.jpg",
      "Catalogue series synopsis",
    ],
  );
  const xtreamSeriesId = xtreamSeries.rows[0].id;
  const xtreamEpisode = await database.query(
    "INSERT INTO media_items " +
    "(source_id, provider_key, external_id, media_type, title, metadata, poster_url, overview, rating, " +
    "parent_media_item_id, season_number, episode_number, season_name, duration_seconds, is_available, last_seen_at) " +
    "VALUES ($1, 'xtream', '1201', 'episode', $2, '{}'::jsonb, $3, $4, 8.1, $5, 1, 1, $6, 2700, true, now()) RETURNING id",
    [
      xtreamBody.source.id,
      "CI Pilot",
      "https://cdn.example.test/ci-episode.jpg",
      "Pilot episode synopsis",
      xtreamSeriesId,
      "Season One",
    ],
  );
  const xtreamEpisodeId = xtreamEpisode.rows[0].id;
  await database.query(
    "INSERT INTO media_item_secrets (media_item_id, ciphertext) VALUES ($1, $2)",
    [xtreamEpisodeId, encryptPlaybackSecret({ url: "https://cdn.example.test/episode.mp4?auth=CI_EPISODE_STREAM_SECRET" })],
  );

  const episodeGuestDetail = await fetch(
    baseUrl + "/api/catalogue/" + xtreamSeriesId + "/episodes",
  );
  assert.equal(episodeGuestDetail.status, 401, "Series episode details must require authentication.");
  const seriesEpisodesResponse = await fetch(
    baseUrl + "/api/catalogue/" + xtreamSeriesId + "/episodes",
    { headers: { cookie: firstCookie } },
  );
  assert.equal(seriesEpisodesResponse.status, 200);
  const seriesEpisodesBody = await seriesEpisodesResponse.json();
  assert.equal(seriesEpisodesBody.series.title, "CI Catalogue Series");
  assert.equal(seriesEpisodesBody.total, 1);
  assert.equal(seriesEpisodesBody.seasons.length, 1);
  assert.equal(seriesEpisodesBody.seasons[0].name, "Season One");
  assert.equal(seriesEpisodesBody.seasons[0].episodes[0].title, "CI Pilot");
  assert.equal(seriesEpisodesBody.seasons[0].episodes[0].episodeNumber, 1);
  assert.equal(seriesEpisodesBody.seasons[0].episodes[0].durationSeconds, 2700);
  assert.equal(seriesEpisodesBody.seasons[0].episodes[0].isAvailable, true);
  assert.ok(!JSON.stringify(seriesEpisodesBody).includes("CI_PRIVATE_EPISODE_CIPHERTEXT"));
  assert.ok(!JSON.stringify(seriesEpisodesBody).includes(xtreamMarker), "Episode responses must not expose provider credentials.");

  await database.query(
    "UPDATE media_items SET episodes_last_sync_started_at = now() WHERE id = $1",
    [xtreamSeriesId],
  );
  const throttledEpisodeImport = await postJson(
    "/api/catalogue/" + xtreamSeriesId + "/episodes",
    {},
    firstCookie,
  );
  assert.equal(throttledEpisodeImport.status, 429, "Repeated episode imports must be throttled.");


  const disabledChannel = await database.query(
    "SELECT id FROM media_source_channels WHERE source_id = $1 LIMIT 1",
    [m3uBody.source.id],
  );
  assert.equal(disabledChannel.rows.length, 1);
  const disabledChannelSession = await postJson(
    "/api/playback/session",
    { kind: "channel", id: disabledChannel.rows[0].id },
    firstCookie,
  );
  assert.equal(disabledChannelSession.status, 404, "Disabled providers must not issue playback sessions.");

  const guestInvalidPlayback = await postJson(
    "/api/playback/session",
    { kind: "invalid", id: xtreamMovieId },
    firstCookie,
  );
  assert.equal(guestInvalidPlayback.status, 400, "Invalid playback resource types must be rejected.");

  const moviePlaybackSession = await postJson(
    "/api/playback/session",
    { kind: "media", id: xtreamMovieId },
    firstCookie,
  );
  assert.equal(moviePlaybackSession.status, 200);
  const moviePlaybackBody = await moviePlaybackSession.json();
  assert.equal(moviePlaybackBody.title, "CI Catalogue Movie");
  assert.equal(moviePlaybackBody.streamType, "hls");
  assert.match(moviePlaybackBody.playbackUrl, /^\/api\/playback\/stream\?token=/);
  assert.ok(!JSON.stringify(moviePlaybackBody).includes("cdn.example.test"));
  assert.ok(!JSON.stringify(moviePlaybackBody).includes("CI_MOVIE_STREAM_SECRET"));
  assert.ok(!JSON.stringify(moviePlaybackBody).includes("xtream-ci-password-marker"));

  const guestMovieStream = await fetch(baseUrl + moviePlaybackBody.playbackUrl);
  assert.equal(guestMovieStream.status, 401, "Opaque playback tokens must still require the matching authenticated user.");
  const tamperedPlaybackUrl = new URL(moviePlaybackBody.playbackUrl, baseUrl);
  const originalToken = tamperedPlaybackUrl.searchParams.get("token") || "";
  assert.ok(originalToken.length > 12);
  const replacementChar = originalToken[4] === "A" ? "B" : "A";
  tamperedPlaybackUrl.searchParams.set(
    "token",
    originalToken.slice(0, 4) + replacementChar + originalToken.slice(5),
  );
  const tamperedMovieStream = await fetch(tamperedPlaybackUrl, {
    headers: { cookie: firstCookie },
  });
  assert.equal(tamperedMovieStream.status, 401, "Tampering with the encrypted IV must invalidate the playback token.");

  const movieStreamProbe = await fetch(baseUrl + moviePlaybackBody.playbackUrl, {
    headers: { cookie: firstCookie },
  });
  assert.equal(movieStreamProbe.status, 502, "Reserved provider domains must be blocked by the playback proxy.");
  assert.ok(!(await movieStreamProbe.text()).includes("cdn.example.test"));

  const episodePlaybackSession = await postJson(
    "/api/playback/session",
    { kind: "media", id: xtreamEpisodeId },
    firstCookie,
  );
  assert.equal(episodePlaybackSession.status, 200);
  const episodePlaybackBody = await episodePlaybackSession.json();
  assert.equal(episodePlaybackBody.title, "CI Pilot");
  assert.equal(episodePlaybackBody.streamType, "file");
  assert.ok(!JSON.stringify(episodePlaybackBody).includes("CI_EPISODE_STREAM_SECRET"));

  const seriesPlaybackSession = await postJson(
    "/api/playback/session",
    { kind: "media", id: xtreamSeriesId },
    firstCookie,
  );
  assert.equal(seriesPlaybackSession.status, 404, "Series metadata must not be playable as a video resource.");

  const xtreamChannel = await database.query(
    "INSERT INTO media_source_channels (source_id, external_id, title, group_title, tvg_id, stream_url_ciphertext) " +
    "VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [
      xtreamBody.source.id,
      "ci-playback-live",
      "CI Playback Live",
      "Live",
      "ci.playback",
      encryptPlaybackSecret({ url: "https://cdn.example.test/live/channel.ts?auth=CI_LIVE_STREAM_SECRET" }),
    ],
  );
  const channelPlaybackSession = await postJson(
    "/api/playback/session",
    { kind: "channel", id: xtreamChannel.rows[0].id },
    firstCookie,
  );
  assert.equal(channelPlaybackSession.status, 200);
  const channelPlaybackBody = await channelPlaybackSession.json();
  assert.equal(channelPlaybackBody.title, "CI Playback Live");
  assert.equal(channelPlaybackBody.streamType, "mpegts");
  assert.ok(!JSON.stringify(channelPlaybackBody).includes("CI_LIVE_STREAM_SECRET"));
  assert.ok(!JSON.stringify(channelPlaybackBody).includes("cdn.example.test"));


  const emptyMovieProgress = await fetch(baseUrl + "/api/watch-progress/" + xtreamMovieId, {
    headers: { cookie: firstCookie },
  });
  assert.equal(emptyMovieProgress.status, 200);
  assert.equal((await emptyMovieProgress.json()).progress, null);

  const firstMovieProgress = await requestJson(
    "/api/watch-progress/" + xtreamMovieId,
    "PUT",
    { positionSeconds: 120, durationSeconds: 600 },
    firstCookie,
  );
  assert.equal(firstMovieProgress.status, 200);
  const firstMovieProgressBody = await firstMovieProgress.json();
  assert.equal(firstMovieProgressBody.positionSeconds, 120);
  assert.equal(firstMovieProgressBody.durationSeconds, 600);
  assert.equal(firstMovieProgressBody.completedAt, null);

  const storedMovieProgress = await fetch(baseUrl + "/api/watch-progress/" + xtreamMovieId, {
    headers: { cookie: firstCookie },
  });
  const storedMovieProgressBody = await storedMovieProgress.json();
  assert.equal(storedMovieProgressBody.progress.positionSeconds, 120);
  assert.equal(storedMovieProgressBody.progress.durationSeconds, 600);
  assert.equal(storedMovieProgressBody.progress.completedAt, null);

  const continueList = await fetch(baseUrl + "/api/watch-progress?limit=10&offset=0", {
    headers: { cookie: firstCookie },
  });
  assert.equal(continueList.status, 200);
  const continueBody = await continueList.json();
  assert.equal(continueBody.total, 1);
  assert.equal(continueBody.items[0].id, xtreamMovieId);
  assert.equal(continueBody.items[0].progressPercent, 20);
  assert.ok(!JSON.stringify(continueBody).includes("CI_MOVIE_STREAM_SECRET"));
  const continueMovie = continueBody.items.find((item) => item.id === xtreamMovieId);
  assert.ok(continueMovie);
  assert.equal(continueMovie.posterUrl, "https://cdn.example.test/ci-movie.jpg", "Public poster metadata must remain available.");
  assert.ok(!JSON.stringify(continueBody).includes("auth=CI_MOVIE_STREAM_SECRET"));
  assert.ok(!JSON.stringify(continueBody).includes("xtream-ci-password-marker"));

  const completedMovieProgress = await requestJson(
    "/api/watch-progress/" + xtreamMovieId,
    "PUT",
    { positionSeconds: 540, durationSeconds: 600 },
    firstCookie,
  );
  assert.equal(completedMovieProgress.status, 200);
  assert.ok((await completedMovieProgress.json()).completedAt);
  const withoutCompleted = await fetch(baseUrl + "/api/watch-progress", {
    headers: { cookie: firstCookie },
  });
  assert.equal((await withoutCompleted.json()).total, 0, "90% watched content must leave Continue Watching.");

  const rewoundMovieProgress = await requestJson(
    "/api/watch-progress/" + xtreamMovieId,
    "PUT",
    { positionSeconds: 120, durationSeconds: 600 },
    firstCookie,
  );
  assert.equal(rewoundMovieProgress.status, 200);
  assert.equal((await rewoundMovieProgress.json()).completedAt, null);

  const episodeProgressWrite = await requestJson(
    "/api/watch-progress/" + xtreamEpisodeId,
    "PUT",
    { positionSeconds: 135, durationSeconds: 2700 },
    firstCookie,
  );
  assert.equal(episodeProgressWrite.status, 200);
  const episodeContinueList = await fetch(baseUrl + "/api/watch-progress?limit=10&offset=0", {
    headers: { cookie: firstCookie },
  });
  const episodeContinueBody = await episodeContinueList.json();
  assert.equal(episodeContinueBody.total, 2);
  const continueEpisode = episodeContinueBody.items.find((item) => item.id === xtreamEpisodeId);
  assert.ok(continueEpisode);
  assert.equal(continueEpisode.mediaType, "episode");
  assert.equal(continueEpisode.seriesTitle, "CI Catalogue Series");
  assert.equal(continueEpisode.seasonNumber, 1);
  assert.equal(continueEpisode.episodeNumber, 1);
  assert.equal(continueEpisode.progressPercent, 5);

  const outsiderRegistration = await postJson("/api/auth/register", {
    displayName: "CI Outsider",
    email: "ci-outsider-" + randomUUID() + "@example.test",
    password: "NMCTV-CI-Strong-Password-2026!",
  });
  assert.equal(outsiderRegistration.status, 201);
  const outsiderCookie = sessionCookie(outsiderRegistration);
  const outsiderProgress = await fetch(baseUrl + "/api/watch-progress/" + xtreamMovieId, {
    headers: { cookie: outsiderCookie },
  });
  assert.equal(outsiderProgress.status, 404, "Watch progress must not expose another workspace's media item.");
  const outsiderProgressWrite = await requestJson(
    "/api/watch-progress/" + xtreamMovieId,
    "PUT",
    { positionSeconds: 30, durationSeconds: 600 },
    outsiderCookie,
  );
  assert.equal(outsiderProgressWrite.status, 404, "Users cannot write progress for media outside their workspace.");
  const outsiderSession = await postJson(
    "/api/playback/session",
    { kind: "media", id: xtreamMovieId },
    outsiderCookie,
  );
  assert.equal(outsiderSession.status, 404, "Workspace members from another account must not obtain playback sessions.");
  const outsiderStream = await fetch(baseUrl + channelPlaybackBody.playbackUrl, {
    headers: { cookie: outsiderCookie },
  });
  assert.equal(outsiderStream.status, 401, "Playback tokens must be bound to the creating user.");

  const pausePlaybackSource = await requestJson(
    "/api/sources/" + xtreamBody.source.id,
    "PATCH",
    { enabled: false },
    firstCookie,
  );
  assert.equal(pausePlaybackSource.status, 200);
  const revokedStream = await fetch(baseUrl + channelPlaybackBody.playbackUrl, {
    headers: { cookie: firstCookie },
  });
  assert.equal(revokedStream.status, 403, "Disabling a source must revoke already-issued playback tokens.");
  const resumePlaybackSource = await requestJson(
    "/api/sources/" + xtreamBody.source.id,
    "PATCH",
    { enabled: true },
    firstCookie,
  );
  assert.equal(resumePlaybackSource.status, 200);

  const liveProgressWrite = await requestJson(
    "/api/watch-progress/" + xtreamChannel.rows[0].id,
    "PUT",
    { positionSeconds: 15, durationSeconds: 3600 },
    firstCookie,
  );
  assert.equal(liveProgressWrite.status, 404, "Live channels must not create VOD watch progress.");

  const deleteEpisodeProgress = await fetch(baseUrl + "/api/watch-progress/" + xtreamEpisodeId, {
    method: "DELETE",
    headers: { cookie: firstCookie },
  });
  assert.equal(deleteEpisodeProgress.status, 200);
  const afterEpisodeProgressDelete = await fetch(baseUrl + "/api/watch-progress", {
    headers: { cookie: firstCookie },
  });
  assert.equal((await afterEpisodeProgressDelete.json()).total, 1);

  const deleteMovieProgress = await fetch(baseUrl + "/api/watch-progress/" + xtreamMovieId, {
    method: "DELETE",
    headers: { cookie: firstCookie },
  });
  assert.equal(deleteMovieProgress.status, 200);
  const afterAllProgressDelete = await fetch(baseUrl + "/api/watch-progress", {
    headers: { cookie: firstCookie },
  });
  assert.equal((await afterAllProgressDelete.json()).total, 0);

  const addToLibrary = await postJson("/api/library", { mediaItemId: xtreamMovieId }, firstCookie);
  assert.equal(addToLibrary.status, 201);
  const addDuplicateToLibrary = await postJson("/api/library", { mediaItemId: xtreamMovieId }, firstCookie);
  assert.equal(addDuplicateToLibrary.status, 201);

  const libraryResponse = await fetch(baseUrl + "/api/library", {
    headers: { cookie: firstCookie },
  });
  assert.equal(libraryResponse.status, 200);
  const libraryBody = await libraryResponse.json();
  assert.equal(libraryBody.total, 1, "Adding the same title twice must not duplicate a watchlist entry.");
  assert.equal(libraryBody.items[0].id, xtreamMovieId);
  assert.equal(libraryBody.items[0].inLibrary, true);
  assert.ok(!JSON.stringify(libraryBody).includes("CI_PRIVATE_STREAM_CIPHERTEXT"));

  const removeFromLibrary = await fetch(baseUrl + "/api/library?mediaItemId=" + encodeURIComponent(xtreamMovieId), {
    method: "DELETE",
    headers: { cookie: firstCookie },
  });
  assert.equal(removeFromLibrary.status, 200);
  const emptyLibrary = await fetch(baseUrl + "/api/library", {
    headers: { cookie: firstCookie },
  });
  assert.equal((await emptyLibrary.json()).total, 0);

  const unsupportedM3UCatalogue = await postJson(
    "/api/sources/" + m3uBody.source.id + "/catalogue/sync",
    {},
    firstCookie,
  );
  assert.equal(unsupportedM3UCatalogue.status, 409, "Catalogue import must reject non-Xtream sources.");


  const sourceList = await fetch(baseUrl + "/api/sources", {
    headers: { cookie: firstCookie },
  });
  const listed = await sourceList.json();
  assert.equal(listed.sources.length, 3);
  const failedSourceSummary = listed.sources.find((source) => source.id === blockedSource.source.id);
  assert.equal(failedSourceSummary.syncStatus, "failed");
  assert.equal(failedSourceSummary.channelCount, 0);
  assert.ok(!JSON.stringify(listed).includes("127.0.0.1"));
  assert.ok(!JSON.stringify(listed).includes(m3uMarker));
  assert.ok(!JSON.stringify(listed).includes(xtreamMarker));

  const removeBlockedSource = await requestJson(
    "/api/sources/" + blockedSource.source.id,
    "DELETE",
    undefined,
    firstCookie,
  );
  assert.equal(removeBlockedSource.status, 200);

  const removeM3u = await requestJson(
    "/api/sources/" + m3uBody.source.id,
    "DELETE",
    undefined,
    firstCookie,
  );
  assert.equal(removeM3u.status, 200);
  const removedSecret = await database.query(
    "SELECT 1 FROM media_source_secrets WHERE media_source_id = $1",
    [m3uBody.source.id],
  );
  assert.equal(removedSecret.rows.length, 0, "Removing a source must cascade-delete its encrypted secret.");

  const removeXtream = await requestJson(
    "/api/sources/" + xtreamBody.source.id,
    "DELETE",
    undefined,
    firstCookie,
  );
  assert.equal(removeXtream.status, 200);
  const removedCatalogue = await database.query(
    "SELECT 1 FROM media_items WHERE source_id = $1",
    [xtreamBody.source.id],
  );
  assert.equal(removedCatalogue.rows.length, 0, "Removing a source must cascade-delete its imported catalogue.");
  const removedItemSecrets = await database.query(
    "SELECT 1 FROM media_item_secrets WHERE media_item_id = $1",
    [xtreamMovieId],
  );
  assert.equal(removedItemSecrets.rows.length, 0, "Removing a source must cascade-delete encrypted item stream data.");
  const removedEpisodeSecrets = await database.query(
    "SELECT 1 FROM media_item_secrets WHERE media_item_id = $1",
    [xtreamEpisodeId],
  );
  assert.equal(removedEpisodeSecrets.rows.length, 0, "Removing a source must cascade-delete encrypted episode stream data.");
  const removedWatchProgress = await database.query(
    "SELECT 1 FROM watch_progress WHERE media_item_id IN ($1, $2)",
    [xtreamMovieId, xtreamEpisodeId],
  );
  assert.equal(removedWatchProgress.rows.length, 0, "Removing a source must cascade-delete watch progress.");


  const duplicate = await postJson("/api/auth/register", { email, password });
  assert.equal(duplicate.status, 409, "Duplicate email registration must be rejected.");

  const logout = await postJson("/api/auth/logout", {}, firstCookie);
  assert.equal(logout.status, 200, "Logout endpoint must revoke the current session.");

  const revoked = await fetch(baseUrl + "/api/auth/me", {
    headers: { cookie: firstCookie },
  });
  assert.equal(revoked.status, 401, "A logged-out session must no longer authenticate.");

  const login = await postJson("/api/auth/login", { email, password });
  assert.equal(login.status, 200, "Valid credentials must sign in.");
  const secondCookie = sessionCookie(login);

  const relogin = await fetch(baseUrl + "/api/auth/me", {
    headers: { cookie: secondCookie },
  });
  assert.equal(relogin.status, 200, "The new login session must authenticate.");

  process.stdout.write("NMCTV smoke test passed: auth lifecycle, workspace access, catalogue privacy, encrypted HLS/MPEG-TS playback sessions, protected streaming and live source revocation.\n");
} catch (error) {
  process.stderr.write((error instanceof Error ? error.stack : String(error)) + "\n");
  process.stderr.write(serverLog + "\n");
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    delay(5000),
  ]);
  await database.end();
}
