export type MediaStreamType = "hls" | "mpegts" | "file";

function isHlsMimeType(contentType: string | null | undefined): boolean {
  const value = (contentType ?? "").toLowerCase();
  return value.includes("application/vnd.apple.mpegurl") ||
    value.includes("application/x-mpegurl") ||
    value.includes("audio/mpegurl") ||
    value.includes("audio/x-mpegurl") ||
    value.includes("application/mpegurl");
}

const KNOWN_FILE_EXTENSION = /\.(?:mp4|m4v|mov|mkv|webm|avi|wmv|mpg|mpeg|m4a|mp3|aac|ogg|wav)$/i;

export function needsMediaStreamTypeProbe(input: string): boolean {
  try {
    const path = new URL(input).pathname;
    return !/\.(?:m3u8?|m3u|ts|m2ts|flv)$/i.test(path) &&
      !KNOWN_FILE_EXTENSION.test(path);
  } catch {
    return false;
  }
}

export function detectMediaStreamType(
  input: string,
  contentType?: string | null,
): MediaStreamType {
  try {
    const url = new URL(input);
    if (/\.(?:m3u8?|m3u)$/i.test(url.pathname) || isHlsMimeType(contentType)) return "hls";
    if (/\.(?:ts|m2ts|flv)$/i.test(url.pathname)) return "mpegts";
    const mime = (contentType ?? "").toLowerCase();
    if (
      mime.includes("video/mp2t") ||
      mime.includes("video/mpeg") ||
      mime.includes("video/x-flv") ||
      mime.includes("application/x-flv")
    ) return "mpegts";
  } catch {
    return "file";
  }
  return "file";
}
