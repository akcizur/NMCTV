export function isHlsPlaylistUrl(input: string): boolean {
  try {
    const url = new URL(input);
    return /\.(?:m3u8?|m3u)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function isHlsMimeType(contentType: string | null | undefined): boolean {
  const value = (contentType ?? "").toLowerCase();
  return value.includes("application/vnd.apple.mpegurl") ||
    value.includes("application/x-mpegurl") ||
    value.includes("audio/mpegurl") ||
    value.includes("audio/x-mpegurl") ||
    value.includes("application/mpegurl");
}

function resolveHlsResource(reference: string, baseUrl: string): string {
  const value = reference.trim();
  if (!value) throw new Error("The HLS playlist contains an empty resource URI.");
  if (/^data:/i.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value, baseUrl);
  } catch {
    throw new Error("The HLS playlist contains an invalid resource URI.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("The HLS playlist contains an unsupported resource URI.");
  }
  if (url.username || url.password) {
    throw new Error("The HLS playlist contains embedded resource credentials.");
  }
  if (url.toString().length > 4096) {
    throw new Error("The HLS resource URI is too long.");
  }
  return url.toString();
}

/**
 * Rewrites every network resource in an HLS playlist (segments, child
 * playlists, encryption keys, maps and rendition URIs) through a same-origin
 * URL supplied by the caller. The callback must return an opaque, authorised
 * proxy URL; upstream URLs are never emitted in the rewritten manifest.
 */
export function rewriteHlsPlaylist(
  playlist: string,
  baseUrl: string,
  toProxyUrl: (absoluteUrl: string) => string,
): string {
  if (playlist.length > 8 * 1024 * 1024) {
    throw new Error("The HLS playlist exceeds the allowed size.");
  }
  const lines = playlist.split(/\r?\n/);
  const first = lines.find((line) => line.trim().length > 0)?.trim();
  if (first !== "#EXTM3U") {
    throw new Error("The provider did not return a valid HLS playlist.");
  }

  return lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    if (trimmed.startsWith("#")) {
      return line.replace(/(URI=")([^"]+)(")/g, (_match, prefix: string, uri: string, suffix: string) => {
        const absoluteUrl = resolveHlsResource(uri, baseUrl);
        return prefix + (absoluteUrl.startsWith("data:") ? absoluteUrl : toProxyUrl(absoluteUrl)) + suffix;
      });
    }

    const absoluteUrl = resolveHlsResource(trimmed, baseUrl);
    const leadingWhitespace = line.match(/^\s*/)?.[0] ?? "";
    const trailingWhitespace = line.match(/\s*$/)?.[0] ?? "";
    return leadingWhitespace +
      (absoluteUrl.startsWith("data:") ? absoluteUrl : toProxyUrl(absoluteUrl)) +
      trailingWhitespace;
  }).join("\n");
}
