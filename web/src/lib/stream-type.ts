export type MediaStreamType = "hls" | "mpegts" | "file";

export function detectMediaStreamType(input: string): MediaStreamType {
  try {
    const url = new URL(input);
    if (/\.(?:m3u8?|m3u)$/i.test(url.pathname)) return "hls";
    if (/\.(?:ts|m2ts|flv)$/i.test(url.pathname)) return "mpegts";
  } catch {
    return "file";
  }
  return "file";
}
