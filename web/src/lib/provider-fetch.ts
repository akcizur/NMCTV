import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpRequest, type IncomingMessage, type RequestOptions as HttpRequestOptions } from "node:http";
import { request as httpsRequest } from "node:https";

export class ProviderFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderFetchError";
  }
}

type PinnedAddress = { address: string; family: 4 | 6 };

const ALLOWED_PORTS = new Set([
  80, 443, 8000, 8080, 8443, 8880, 25461, 25463,
  2052, 2053, 2082, 2083, 2086, 2087, 2095, 2096,
]);
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 15_000;
const REQUEST_TOTAL_TIMEOUT_MS = 12_000;

function ipv4ToNumber(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = (value * 256 + octet) >>> 0;
  }
  return value >>> 0;
}

function isInIpv4Range(address: string, network: string, prefix: number): boolean {
  const value = ipv4ToNumber(address);
  const base = ipv4ToNumber(network);
  if (value === null || base === null) return true;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return ((value & mask) >>> 0) === ((base & mask) >>> 0);
}

function expandIpv6(address: string): number[] | null {
  const value = address.toLowerCase();
  if (value.includes("%") || value.includes(".")) return null;
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const parts = [...left, ...Array(Math.max(0, missing)).fill("0"), ...right];
  if (parts.length !== 8 || parts.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
  return parts.map((part) => Number.parseInt(part, 16));
}

export function isPublicIpAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const blocked: Array<[string, number]> = [
      ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
      ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
      ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
      ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
      ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
    ];
    return !blocked.some(([network, prefix]) => isInIpv4Range(address, network, prefix));
  }

  if (family === 6) {
    const parts = expandIpv6(address);
    if (!parts) return false;
    const first = parts[0];
    // Only global-unicast 2000::/3 is accepted. Special-purpose, transition,
    // documentation and mapped addresses are rejected explicitly.
    if (first < 0x2000 || first > 0x3fff) return false;
    if (parts[0] === 0x2001 && (parts[1] <= 0x01ff || parts[1] === 0x0db8)) return false;
    if (parts[0] === 0x2002 || parts[0] === 0x3fff) return false;
    return true;
  }

  return false;
}

function validatedUrl(input: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new ProviderFetchError("The provider URL is invalid.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new ProviderFetchError("Only HTTP and HTTPS provider URLs are supported.");
  }
  if (parsed.username || parsed.password) {
    throw new ProviderFetchError("Credentials must not be embedded in the provider URL.");
  }
  if (parsed.hash) parsed.hash = "";

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test") ||
    hostname.endsWith(".invalid") ||
    hostname.endsWith(".example") ||
    hostname.endsWith(".onion")
  ) {
    throw new ProviderFetchError("The provider hostname is not publicly routable.");
  }

  const port = parsed.port ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80;
  if (!ALLOWED_PORTS.has(port)) {
    throw new ProviderFetchError("The provider port is not allowed.");
  }
  return parsed;
}

async function resolvePublicAddresses(hostname: string): Promise<PinnedAddress[]> {
  const ipFamily = isIP(hostname);
  if (ipFamily) {
    if (!isPublicIpAddress(hostname)) {
      throw new ProviderFetchError("The provider address is not publicly routable.");
    }
    return [{ address: hostname, family: ipFamily as 4 | 6 }];
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ProviderFetchError("The provider hostname could not be resolved.");
  }

  if (
    addresses.length === 0 ||
    addresses.some((entry) => !isPublicIpAddress(entry.address))
  ) {
    throw new ProviderFetchError("The provider hostname resolves to a non-public address.");
  }

  return addresses.map((entry) => ({
    address: entry.address,
    family: entry.family as 4 | 6,
  }));
}

type RequestResult = {
  statusCode: number;
  location: string | null;
  body: Buffer;
  contentType: string;
};

function requestPinned(
  url: URL,
  address: PinnedAddress,
  maxBytes: number,
): Promise<RequestResult> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? httpsRequest : httpRequest;

    const pinnedLookup = ((
      _hostname: string,
      options: unknown,
      callback: (...args: unknown[]) => void,
    ) => {
      if (
        typeof options === "object" &&
        options !== null &&
        "all" in options &&
        Boolean((options as { all?: boolean }).all)
      ) {
        callback(null, [{ address: address.address, family: address.family }]);
      } else {
        callback(null, address.address, address.family);
      }
    }) as NonNullable<HttpRequestOptions["lookup"]>;

    const request = transport(
      url,
      {
        method: "GET",
        agent: false,
        lookup: pinnedLookup,
        headers: {
          Accept: "application/x-mpegURL, audio/x-mpegurl, application/vnd.apple.mpegurl, application/json, text/plain;q=0.9, */*;q=0.1",
          "Accept-Encoding": "identity",
          "User-Agent": "NMCTV/1.0 media-source-sync",
          Connection: "close",
        },
      },
      (response) => {
        const statusCode = response.statusCode ?? 0;
        const rawLocation = response.headers.location;
        const location = Array.isArray(rawLocation) ? rawLocation[0] ?? null : rawLocation ?? null;
        const contentLength = Number(response.headers["content-length"] ?? 0);

        if (location && [301, 302, 303, 307, 308].includes(statusCode)) {
          response.resume();
          resolve({
            statusCode,
            location,
            body: Buffer.alloc(0),
            contentType: "",
          });
          return;
        }

        if (contentLength > maxBytes) {
          response.destroy();
          reject(new ProviderFetchError("The provider response exceeds the allowed size."));
          return;
        }

        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += buffer.length;
          if (size > maxBytes) {
            request.destroy(new ProviderFetchError("The provider response exceeds the allowed size."));
            return;
          }
          chunks.push(buffer);
        });
        response.on("error", (error) => reject(error));
        response.on("end", () => {
          resolve({
            statusCode,
            location: null,
            body: Buffer.concat(chunks),
            contentType: String(response.headers["content-type"] ?? ""),
          });
        });
      },
    );

    const totalTimeout = setTimeout(() => {
      request.destroy(new ProviderFetchError("The provider request exceeded the total time limit."));
    }, REQUEST_TOTAL_TIMEOUT_MS);
    request.on("close", () => clearTimeout(totalTimeout));
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new ProviderFetchError("The provider request timed out."));
    });
    request.on("error", (error) => {
      clearTimeout(totalTimeout);
      reject(error);
    });
    request.end();
  });
}

export async function fetchProviderText(
  input: string,
  options: { maxBytes?: number } = {},
): Promise<{ text: string; contentType: string; finalUrl: string }> {
  const maxBytes = options.maxBytes ?? 12 * 1024 * 1024;
  let current = validatedUrl(input);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    const hostname = current.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const addresses = await resolvePublicAddresses(hostname);
    const result = await requestPinned(current, addresses[0], maxBytes);

    if (result.location) {
      if (redirectCount === MAX_REDIRECTS) {
        throw new ProviderFetchError("The provider redirected too many times.");
      }
      try {
        current = validatedUrl(new URL(result.location, current).toString());
      } catch (error) {
        if (error instanceof ProviderFetchError) throw error;
        throw new ProviderFetchError("The provider returned an invalid redirect.");
      }
      continue;
    }

    if (result.statusCode < 200 || result.statusCode >= 300) {
      throw new ProviderFetchError("The provider returned HTTP " + result.statusCode + ".");
    }
    if (result.body.length === 0) {
      throw new ProviderFetchError("The provider returned an empty response.");
    }

    return {
      text: result.body.toString("utf8"),
      contentType: result.contentType,
      finalUrl: current.toString(),
    };
  }

  throw new ProviderFetchError("The provider could not be reached.");
}


type ProviderStreamOptions = {
  range?: string | null;
  signal?: AbortSignal;
};

export type ProviderStreamResult = {
  response: IncomingMessage;
  finalUrl: string;
  statusCode: number;
};

export function isValidProviderByteRange(value: string): boolean {
  if (!value.startsWith("bytes=") || value.length > 80) return false;
  const spec = value.slice(6);
  if (!spec || spec.includes(",")) return false;
  const separator = spec.indexOf("-");
  if (separator < 0 || separator !== spec.lastIndexOf("-")) return false;
  const start = spec.slice(0, separator);
  const end = spec.slice(separator + 1);
  if (!start && !end) return false;
  const isDigits = (part: string) => !part || [...part].every((char) => char >= "0" && char <= "9");
  if (!isDigits(start) || !isDigits(end)) return false;
  if (start.length > 16 || end.length > 16) return false;
  if (start && end && BigInt(start) > BigInt(end)) return false;
  return true;
}

function requestPinnedStream(
  url: URL,
  address: PinnedAddress,
  range: string | null,
  signal?: AbortSignal,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? httpsRequest : httpRequest;
    const pinnedLookup = ((
      _hostname: string,
      options: unknown,
      callback: (...args: unknown[]) => void,
    ) => {
      if (
        typeof options === "object" &&
        options !== null &&
        "all" in options &&
        Boolean((options as { all?: boolean }).all)
      ) {
        callback(null, [{ address: address.address, family: address.family }]);
      } else {
        callback(null, address.address, address.family);
      }
    }) as NonNullable<HttpRequestOptions["lookup"]>;

    const headers: Record<string, string> = {
      Accept: "*/*",
      "Accept-Encoding": "identity",
      "User-Agent": "NMCTV/1.0 media-playback",
      Connection: "close",
    };
    if (range) headers.Range = range;

    const request = transport(url, {
      method: "GET",
      agent: false,
      lookup: pinnedLookup,
      headers,
    });

    let settled = false;
    const connectionTimeout = setTimeout(() => {
      request.destroy(new ProviderFetchError("The provider connection timed out."));
    }, REQUEST_TIMEOUT_MS);

    const abort = () => {
      request.destroy(new ProviderFetchError("The playback request was cancelled."));
    };

    if (signal?.aborted) {
      clearTimeout(connectionTimeout);
      reject(new ProviderFetchError("The playback request was cancelled."));
      return;
    }
    signal?.addEventListener("abort", abort, { once: true });

    request.on("response", (response) => {
      settled = true;
      clearTimeout(connectionTimeout);
      response.once("close", () => signal?.removeEventListener("abort", abort));
      resolve(response);
    });
    request.on("error", (error) => {
      clearTimeout(connectionTimeout);
      signal?.removeEventListener("abort", abort);
      if (!settled) reject(error);
    });
    request.setTimeout(30_000, () => {
      request.destroy(new ProviderFetchError("The provider stream became inactive."));
    });
    request.end();
  });
}

export async function fetchProviderStream(
  input: string,
  options: ProviderStreamOptions = {},
): Promise<ProviderStreamResult> {
  const range = options.range?.trim() || null;
  if (range && !isValidProviderByteRange(range)) {
    throw new ProviderFetchError("The requested byte range is invalid.");
  }

  let current = validatedUrl(input);
  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    if (options.signal?.aborted) {
      throw new ProviderFetchError("The playback request was cancelled.");
    }

    const hostname = current.hostname.replaceAll("[", "").replaceAll("]", "").toLowerCase();
    const addresses = await resolvePublicAddresses(hostname);
    const response = await requestPinnedStream(current, addresses[0], range, options.signal);
    const statusCode = response.statusCode ?? 0;
    const rawLocation = response.headers.location;
    const location = Array.isArray(rawLocation) ? rawLocation[0] ?? null : rawLocation ?? null;

    if (location && [301, 302, 303, 307, 308].includes(statusCode)) {
      response.destroy();
      if (redirectCount === MAX_REDIRECTS) {
        throw new ProviderFetchError("The provider redirected too many times.");
      }
      try {
        current = validatedUrl(new URL(location, current).toString());
      } catch (error) {
        if (error instanceof ProviderFetchError) throw error;
        throw new ProviderFetchError("The provider returned an invalid redirect.");
      }
      continue;
    }

    if (![200, 206, 416].includes(statusCode)) {
      response.resume();
      throw new ProviderFetchError("The provider returned HTTP " + statusCode + ".");
    }

    return { response, finalUrl: current.toString(), statusCode };
  }

  throw new ProviderFetchError("The provider could not be reached.");
}
