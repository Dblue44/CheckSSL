import punycode from "punycode/punycode.js";
import type { ParsedTarget } from "@/types/ssl";

const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//;
const SPLIT_TOKENS_REGEX = /[\r\n,;\t\s]+/;
// URL converts Unicode hostnames to Punycode; IDN top-level labels use xn-- too.
const VALID_HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9](?:[a-z0-9-]{0,57}[a-z0-9])?)$/i;
const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;

function isValidIpv4Format(host: string): boolean {
  if (!IPV4_REGEX.test(host)) return false;
  const octets = host.split(".");
  for (let i = 0; i < octets.length; i += 1) {
    const num = Number(octets[i]);
    if (!Number.isInteger(num) || num < 0 || num > 255) return false;
  }
  return true;
}

function isValidHostname(host: string): boolean {
  if (!host) return false;
  if (host.startsWith("[") && host.endsWith("]")) {
    return host.length > 2;
  }
  if (isValidIpv4Format(host)) return true;
  return VALID_HOSTNAME_REGEX.test(host);
}

export function parseTargetInput(rawInput: string): ParsedTarget | null {
  const cleaned = rawInput.trim().replace(/^["'`]+|["'`]+$/g, "");
  if (!cleaned || cleaned.startsWith("#") || cleaned.startsWith("//")) {
    return null;
  }

  const normalizedUrl = SCHEME_REGEX.test(cleaned)
    ? cleaned
    : `https://${cleaned}`;

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const rawHostname = parsed.hostname.toLowerCase();
  if (!isValidHostname(rawHostname)) {
    return null;
  }

  const host =
    rawHostname.startsWith("[") && rawHostname.endsWith("]")
      ? rawHostname.slice(1, -1)
      : rawHostname;

  let port = 443;
  if (parsed.port) {
    const parsedPort = Number(parsed.port);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      return null;
    }
    port = parsedPort;
  }

  const unicodeHost = punycode.toUnicode(host);
  const displayHost = port === 443 ? unicodeHost : `${unicodeHost}:${port}`;

  return {
    id: `${host}:${port}`,
    input: cleaned,
    host,
    port,
    displayHost,
  };
}

export interface ParseUrlListResult {
  targets: ParsedTarget[];
  invalidLines: string[];
  duplicatesRemoved: number;
}

export function parseUrlList(rawText: string): ParseUrlListResult {
  const seen = new Set<string>();
  const targets: ParsedTarget[] = [];
  const invalidLines: string[] = [];
  let duplicatesRemoved = 0;

  const lines = rawText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;

    const tokens = line.split(SPLIT_TOKENS_REGEX);
    for (let j = 0; j < tokens.length; j += 1) {
      const token = tokens[j].trim();
      if (!token || token.startsWith("#")) continue;

      const target = parseTargetInput(token);
      if (!target) {
        invalidLines.push(token);
        continue;
      }

      if (seen.has(target.id)) {
        duplicatesRemoved += 1;
        continue;
      }

      seen.add(target.id);
      targets.push(target);
    }
  }

  return { targets, invalidLines, duplicatesRemoved };
}
