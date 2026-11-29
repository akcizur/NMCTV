export type ParsedProgramme = {
  channelId: string;
  title: string;
  description: string;
  category: string | null;
  startsAt: string;
  endsAt: string;
};

const MAX_XMLTV_BYTES = 32 * 1024 * 1024;
export const MAX_XMLTV_PROGRAMMES = 50_000;

function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_entity, token: string) => {
    const normalized = token.toLowerCase();
    if (normalized === "amp") return "&";
    if (normalized === "lt") return "<";
    if (normalized === "gt") return ">";
    if (normalized === "quot") return '"';
    if (normalized === "apos") return "'";
    const codePoint = normalized.startsWith("#x")
      ? Number.parseInt(normalized.slice(2), 16)
      : Number.parseInt(normalized.slice(1), 10);
    if (
      !Number.isInteger(codePoint) ||
      codePoint < 0 ||
      codePoint > 0x10ffff ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)
    ) return " ";
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return " ";
    }
  });
}

function plainText(value: string, maximum: number): string {
  return decodeXmlEntities(
    value
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]*>/g, " ")
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " "),
  ).trim().slice(0, maximum);
}

function attributes(value: string): Record<string, string> {
  const result: Record<string, string> = {};
  const matcher = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of value.matchAll(matcher)) {
    result[match[1].toLowerCase()] = decodeXmlEntities(match[2] ?? match[3] ?? "");
  }
  return result;
}

function elementText(xml: string, name: string, maximum: number): string {
  const expression = new RegExp("<" + name + "\\b[^>]*>([\\s\\S]*?)<\\/" + name + "\\s*>", "i");
  const match = xml.match(expression);
  return match ? plainText(match[1], maximum) : "";
}

export function parseXmltvTimestamp(value: string): string | null {
  const match = value.trim().match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?$/,
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const utc = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) return null;

  let offsetMinutes = 0;
  if (match[7]) {
    const offsetHours = Number(match[8]);
    const offsetRemainder = Number(match[9]);
    if (
      offsetHours > 14 ||
      offsetRemainder > 59 ||
      (offsetHours === 14 && offsetRemainder !== 0)
    ) return null;
    offsetMinutes = (offsetHours * 60 + offsetRemainder) * (match[7] === "+" ? 1 : -1);
  }

  return new Date(utc - offsetMinutes * 60_000).toISOString();
}

export function parseXmltv(
  xml: string,
  options: { maxProgrammes?: number } = {},
): ParsedProgramme[] {
  if (Buffer.byteLength(xml, "utf8") > MAX_XMLTV_BYTES) {
    throw new Error("The XMLTV document exceeds the 32 MB limit.");
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error("XMLTV documents with DTD or entity declarations are not supported.");
  }

  const maximum = Math.min(
    MAX_XMLTV_PROGRAMMES,
    Math.max(1, Math.floor(options.maxProgrammes ?? MAX_XMLTV_PROGRAMMES)),
  );
  const programmes: ParsedProgramme[] = [];
  const matcher = /<programme\b([^>]*)>([\s\S]*?)<\/programme\s*>/gi;

  for (const match of xml.matchAll(matcher)) {
    const attrs = attributes(match[1]);
    const channelId = plainText(attrs.channel ?? "", 200);
    const startsAt = parseXmltvTimestamp(attrs.start ?? "");
    const endsAt = parseXmltvTimestamp(attrs.stop ?? "");
    const title = elementText(match[2], "title", 300);
    if (!channelId || !startsAt || !endsAt || !title) continue;
    if (Date.parse(endsAt) <= Date.parse(startsAt)) continue;

    programmes.push({
      channelId,
      title,
      description: elementText(match[2], "desc", 4_000),
      category: elementText(match[2], "category", 120) || null,
      startsAt,
      endsAt,
    });
    if (programmes.length > maximum) {
      throw new Error("The XMLTV feed exceeds the " + maximum + " programme import limit.");
    }
  }

  if (programmes.length === 0) {
    throw new Error("The XMLTV feed did not contain any valid programme records.");
  }
  return programmes;
}
