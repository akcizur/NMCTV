import { NextResponse } from "next/server";
import { detectMediaStreamType, needsMediaStreamTypeProbe } from "@/src/lib/stream-type";
import { fetchProviderStream } from "@/src/lib/provider-fetch";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { decryptMediaSourceValue } from "@/src/lib/source-secrets";
import {
  createPlaybackToken,
  findAuthorizedPlaybackResource,
  getPlaybackProxyUrl,
  isResourceId,
  PLAYBACK_SESSION_TTL_MS,
  type PlaybackResourceKind,
} from "@/src/lib/playback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid playback request." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid playback request." }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  if (
    (payload.kind !== "media" && payload.kind !== "channel") ||
    !isResourceId(payload.id)
  ) {
    return NextResponse.json({ error: "Invalid playback request." }, { status: 400 });
  }

  const kind = payload.kind as PlaybackResourceKind;
  const resource = await findAuthorizedPlaybackResource(kind, payload.id, user.id);
  if (!resource) {
    return NextResponse.json({ error: "Playback is not available." }, { status: 404 });
  }

  try {
    const stored = decryptMediaSourceValue<unknown>(resource.ciphertext);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      throw new Error("Stored playback address is invalid.");
    }
    const url = (stored as Record<string, unknown>).url;
    if (typeof url !== "string" || url.length > 4096) {
      throw new Error("Stored playback address is invalid.");
    }

    const expiresAt = Date.now() + PLAYBACK_SESSION_TTL_MS;
    const token = createPlaybackToken({
      userId: user.id,
      resourceKind: kind,
      resourceId: resource.id,
      url,
      expiresAt,
    });

    return NextResponse.json({
      title: resource.title,
      mediaType: resource.mediaType,
      durationSeconds: resource.durationSeconds,
      streamType: await (async () => {
        if (!needsMediaStreamTypeProbe(url)) return detectMediaStreamType(url);
        const probe = await fetchProviderStream(url, { range: "bytes=0-0" });
        try {
          const contentType = probe.response.headers["content-type"];
          return detectMediaStreamType(
            url,
            Array.isArray(contentType) ? contentType[0] : contentType,
          );
        } finally {
          probe.response.destroy();
        }
      })(),
      playbackUrl: getPlaybackProxyUrl(token),
      expiresAt: new Date(expiresAt).toISOString(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Playback could not be prepared." }, { status: 503 });
  }
}
