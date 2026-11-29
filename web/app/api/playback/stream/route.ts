import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/src/lib/auth";
import { encryptMediaSourceValue } from "@/src/lib/source-secrets";
import {
  fetchProviderStream,
  ProviderFetchError,
} from "@/src/lib/provider-fetch";
import {
  findAuthorizedPlaybackResource,
  getPlaybackProxyUrl,
  readPlaybackToken,
  type PlaybackTokenPayload,
} from "@/src/lib/playback";
import { isHlsMimeType, isHlsPlaylistUrl, rewriteHlsPlaylist } from "@/src/lib/hls-playlist";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_PLAYLIST_BYTES = 8 * 1024 * 1024;

function secureHeaders(): Headers {
  return new Headers({
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
  });
}

async function readPlaylist(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of stream as AsyncIterable<Buffer | string>) {
      const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += value.length;
      if (size > MAX_PLAYLIST_BYTES) {
        (stream as { destroy?: () => void }).destroy?.();
        throw new Error("The HLS playlist exceeds the allowed size.");
      }
      chunks.push(value);
    }
  } catch (error) {
    throw error;
  }
  return Buffer.concat(chunks).toString("utf8");
}

function childProxyUrl(payload: PlaybackTokenPayload, url: string): string {
  const childToken = encryptMediaSourceValue({
    ...payload,
    url,
  });
  return getPlaybackProxyUrl(childToken);
}

function safeProviderHeader(value: string | string[] | undefined): string | null {
  const result = Array.isArray(value) ? value[0] : value;
  if (!result || result.length > 512 || /[\r\n]/.test(result)) return null;
  return result;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const token = new URL(request.url).searchParams.get("token") ?? "";
  let payload: PlaybackTokenPayload;
  try {
    payload = readPlaybackToken(token);
  } catch {
    return NextResponse.json({ error: "Playback session is invalid." }, { status: 401 });
  }

  if (payload.userId !== user.id || payload.expiresAt <= Date.now()) {
    return NextResponse.json({ error: "Playback session has expired." }, { status: 401 });
  }

  const resource = await findAuthorizedPlaybackResource(
    payload.resourceKind,
    payload.resourceId,
    user.id,
  );
  if (!resource) {
    return NextResponse.json({ error: "Playback access has been revoked." }, { status: 403 });
  }

  try {
    const hlsUrl = isHlsPlaylistUrl(payload.url);
    const upstream = await fetchProviderStream(payload.url, {
      range: hlsUrl ? null : request.headers.get("range"),
      signal: request.signal,
    });

    const upstreamType = safeProviderHeader(upstream.response.headers["content-type"]) ?? "";
    const hlsMimeType = isHlsMimeType(upstreamType);
    const shouldRewrite = upstream.statusCode === 200 && (hlsUrl || hlsMimeType);
    if ((hlsUrl || hlsMimeType) && !shouldRewrite) {
      upstream.response.destroy();
      return NextResponse.json({ error: "The media provider returned an invalid playlist response." }, { status: 502 });
    }

    if (shouldRewrite) {
      const manifest = await readPlaylist(upstream.response);
      const rewritten = rewriteHlsPlaylist(
        manifest,
        upstream.finalUrl,
        (url) => childProxyUrl(payload, url),
      );
      const headers = secureHeaders();
      headers.set("Content-Type", "application/vnd.apple.mpegurl");
      headers.set("Content-Length", String(Buffer.byteLength(rewritten, "utf8")));
      return new Response(rewritten, { status: 200, headers });
    }

    const headers = secureHeaders();
    const contentType = upstreamType || "application/octet-stream";
    headers.set("Content-Type", contentType);

    const contentLength = safeProviderHeader(upstream.response.headers["content-length"]);
    if (contentLength && /^\d+$/.test(contentLength)) {
      headers.set("Content-Length", contentLength);
    }

    const contentRange = safeProviderHeader(upstream.response.headers["content-range"]);
    if (contentRange && /^bytes (?:\d+-\d+|\*)\/(?:\d+|\*)$/.test(contentRange)) {
      headers.set("Content-Range", contentRange);
    }
    headers.set("Accept-Ranges", "bytes");

    const lastModified = safeProviderHeader(upstream.response.headers["last-modified"]);
    if (lastModified) headers.set("Last-Modified", lastModified);

    return new Response(
      Readable.toWeb(upstream.response) as ReadableStream<Uint8Array>,
      { status: upstream.statusCode, headers },
    );
  } catch (error) {
    if (error instanceof ProviderFetchError) {
      const status = error.message.includes("cancelled") ? 499 : 502;
      return NextResponse.json({ error: "The media provider could not deliver this stream." }, { status });
    }
    return NextResponse.json({ error: "The media stream could not be delivered." }, { status: 502 });
  }
}
