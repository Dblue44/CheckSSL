import dns from "node:dns/promises";
import net from "node:net";
import tls, { type DetailedPeerCertificate } from "node:tls";
import type {
  CertificateInfo,
  ParsedTarget,
  SslCheckApiResponse,
  SslServerStatus,
} from "@/types/ssl";

const MS_PER_DAY = 86_400_000;
const DEFAULT_TIMEOUT_MS = 8_000;
const MIN_TIMEOUT_MS = 1_500;
const MAX_TIMEOUT_MS = 15_000;
const DEFAULT_WARNING_DAYS = 30;

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  CERT_HAS_EXPIRED: "Срок действия сертификата истёк",
  CERT_NOT_YET_VALID: "Сертификат ещё не вступил в силу",
  DEPTH_ZERO_SELF_SIGNED_CERT: "Самоподписанный сертификат",
  SELF_SIGNED_CERT_IN_CHAIN: "Самоподписанный сертификат в цепочке доверия",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE:
    "Не удалось проверить цепочку (отсутствует промежуточный сертификат)",
  UNABLE_TO_GET_ISSUER_CERT: "Не найден сертификат издателя",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY:
    "Неизвестный центр сертификации (нет в списке доверенных)",
  ERR_TLS_CERT_ALTNAME_INVALID: "Имя домена не совпадает с сертификатом",
  HOSTNAME_MISMATCH: "Имя домена не совпадает с сертификатом",
  CERT_REVOKED: "Сертификат отозван",
  CERT_SIGNATURE_FAILURE: "Недействительная подпись сертификата",
  UNABLE_TO_DECRYPT_CERT_SIGNATURE: "Ошибка расшифровки подписи сертификата",
};

const NETWORK_ERROR_MESSAGES: Record<string, string> = {
  ENOTFOUND: "Домен не найден (ошибка DNS)",
  EAI_AGAIN: "Временная ошибка DNS-резолва",
  ECONNREFUSED: "Соединение отклонено (порт закрыт или HTTPS не настроен)",
  ECONNRESET: "Удалённый сервер сбросил соединение",
  ETIMEDOUT: "Превышено время ожидания ответа сервера",
  EHOSTUNREACH: "Хост недоступен",
  ENETUNREACH: "Сеть недоступна",
  ERR_SSL_WRONG_VERSION_NUMBER:
    "Сервер не поддерживает HTTPS/TLS на указанном порту",
  ERR_SSL_TLSV1_ALERT_UNRECOGNIZED_NAME: "Сервер не распознал имя хоста (SNI)",
  ERR_SSL_UNSUPPORTED_PROTOCOL: "Неподдерживаемая версия протокола TLS",
  ERR_SSL_HANDSHAKE_FAILURE: "Ошибка TLS-рукопожатия (handshake failure)",
};

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b, c] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // multicast & reserved

  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  const ipVersion = net.isIP(normalized);

  if (ipVersion === 4) {
    return isPrivateIpv4(normalized);
  }

  if (ipVersion === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateIpv4(mapped);
      }
      return true;
    }
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA fc00::/7
    if (
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return true; // link-local fe80::/10
    }
    if (normalized.startsWith("ff")) return true; // multicast ff00::/8
    if (normalized.startsWith("2001:db8:")) return true; // documentation
    return false;
  }

  return true;
}

function pickField(value: string | string[] | undefined): string | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function parseSubjectAltNames(raw?: string): string[] {
  if (!raw) return [];
  const entries = raw.split(",");
  const result: string[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const trimmed = entries[i].trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("DNS:")) {
      result.push(trimmed.slice(4));
    } else if (trimmed.startsWith("IP Address:")) {
      result.push(trimmed.slice(11));
    } else {
      result.push(trimmed);
    }
  }

  return result;
}

function buildIssuerChain(leaf: DetailedPeerCertificate): string[] {
  const chain: string[] = [];
  const visited = new Set<string>();
  let current: DetailedPeerCertificate | undefined = leaf;

  while (current && Object.keys(current).length > 0) {
    const key = current.fingerprint256 || current.serialNumber || "";
    if (key && visited.has(key)) break;
    if (key) visited.add(key);

    const cn = pickField(current.subject?.CN);
    const org = pickField(current.subject?.O);
    const label = cn || org || "Неизвестный сертификат";
    chain.push(label);

    const parent: DetailedPeerCertificate | undefined =
      current.issuerCertificate;
    if (!parent || parent === current) break;
    current = parent;
    if (chain.length >= 10) break;
  }

  return chain;
}

function formatAuthError(code: string | null): string | null {
  if (!code) return null;
  if (AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  if (code.includes("Host:") && code.includes("cert")) {
    return "Имя домена не совпадает с сертификатом";
  }
  return code;
}

function formatNetworkError(err: NodeJS.ErrnoException): {
  message: string;
  code: string;
} {
  const code = err.code || "TLS_ERROR";
  if (NETWORK_ERROR_MESSAGES[code]) {
    return { message: NETWORK_ERROR_MESSAGES[code], code };
  }
  if (err.message.toLowerCase().includes("timed out")) {
    return { message: "Превышено время ожидания ответа сервера", code: "ETIMEDOUT" };
  }
  return {
    message: err.message || "Не удалось установить TLS-соединение",
    code,
  };
}

function determineStatus(
  authorized: boolean,
  authorizationError: string | null,
  daysRemaining: number,
  warningDays: number
): SslServerStatus {
  if (daysRemaining <= 0 || authorizationError === "CERT_HAS_EXPIRED") {
    return "expired";
  }
  if (!authorized) {
    return "invalid";
  }
  if (daysRemaining <= warningDays) {
    return "expiring";
  }
  return "valid";
}

async function resolvePublicIp(host: string): Promise<string> {
  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      const err = new Error(
        "Проверка локальных и приватных IP-адресов запрещена"
      ) as NodeJS.ErrnoException;
      err.code = "SSRF_BLOCKED";
      throw err;
    }
    return host;
  }

  const records = await dns.lookup(host, { all: true, verbatim: false });
  if (!records.length) {
    const err = new Error("Домен не найден (ошибка DNS)") as NodeJS.ErrnoException;
    err.code = "ENOTFOUND";
    throw err;
  }

  for (let i = 0; i < records.length; i += 1) {
    if (isPrivateOrReservedIp(records[i].address)) {
      const err = new Error(
        "Домен указывает на приватный или локальный IP-адрес"
      ) as NodeJS.ErrnoException;
      err.code = "SSRF_BLOCKED";
      throw err;
    }
  }

  const ipv4 = records.find((r) => r.family === 4);
  return (ipv4 ?? records[0]).address;
}

function fetchCertificateOverTls(
  connectIp: string,
  targetHost: string,
  port: number,
  timeoutMs: number
): Promise<{
  cert: DetailedPeerCertificate;
  authorized: boolean;
  authorizationError: string | null;
  protocol: string | null;
  cipher: string | null;
}> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      reject(err);
    };

    const socket = tls.connect({
      host: connectIp,
      port,
      servername: net.isIP(targetHost) === 0 ? targetHost : undefined,
      rejectUnauthorized: false,
      timeout: timeoutMs,
    });

    const timer = setTimeout(() => {
      const err = new Error(
        `Превышено время ожидания (${Math.round(timeoutMs / 1000)} сек)`
      ) as NodeJS.ErrnoException;
      err.code = "ETIMEDOUT";
      finishError(err);
    }, timeoutMs);

    socket.once("secureConnect", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      try {
        const cert = socket.getPeerCertificate(true);
        if (!cert || Object.keys(cert).length === 0) {
          socket.destroy();
          const err = new Error(
            "Сервер не предоставил SSL-сертификат"
          ) as NodeJS.ErrnoException;
          err.code = "NO_CERT";
          reject(err);
          return;
        }

        const rawAuthErr: unknown = socket.authorizationError;
        let authorizationError: string | null = null;
        if (rawAuthErr instanceof Error) {
          authorizationError = rawAuthErr.message;
        } else if (typeof rawAuthErr === "string" && rawAuthErr.length > 0) {
          authorizationError = rawAuthErr;
        }

        let authorized = socket.authorized;
        if (authorized && net.isIP(targetHost) === 0) {
          const identityErr = tls.checkServerIdentity(targetHost, cert);
          if (identityErr) {
            authorized = false;
            authorizationError =
              (identityErr as NodeJS.ErrnoException).code ||
              "ERR_TLS_CERT_ALTNAME_INVALID";
          }
        }

        const protocol = socket.getProtocol() ?? null;
        const cipherInfo = socket.getCipher();
        const cipher = cipherInfo?.name ?? null;

        socket.end();
        socket.destroy();

        resolve({
          cert,
          authorized,
          authorizationError,
          protocol,
          cipher,
        });
      } catch (err) {
        socket.destroy();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });

    socket.once("timeout", () => {
      const err = new Error(
        `Превышено время ожидания (${Math.round(timeoutMs / 1000)} сек)`
      ) as NodeJS.ErrnoException;
      err.code = "ETIMEDOUT";
      finishError(err);
    });

    socket.once("error", (err) => {
      finishError(err);
    });
  });
}

export async function checkSslTarget(
  target: ParsedTarget,
  options?: { warningDays?: number; timeoutMs?: number }
): Promise<SslCheckApiResponse> {
  const startedAt = Date.now();
  const warningDays = Math.max(
    1,
    Math.min(365, Math.floor(options?.warningDays ?? DEFAULT_WARNING_DAYS))
  );
  const timeoutMs = Math.max(
    MIN_TIMEOUT_MS,
    Math.min(MAX_TIMEOUT_MS, Math.floor(options?.timeoutMs ?? DEFAULT_TIMEOUT_MS))
  );

  let resolvedIp: string | null = null;

  try {
    resolvedIp = await resolvePublicIp(target.host);

    const { cert, authorized, authorizationError, protocol, cipher } =
      await fetchCertificateOverTls(resolvedIp, target.host, target.port, timeoutMs);

    const validFromDate = new Date(cert.valid_from);
    const validToDate = new Date(cert.valid_to);
    const validFromIso = Number.isNaN(validFromDate.getTime())
      ? cert.valid_from
      : validFromDate.toISOString();
    const validToIso = Number.isNaN(validToDate.getTime())
      ? cert.valid_to
      : validToDate.toISOString();

    const daysRemaining = Number.isNaN(validToDate.getTime())
      ? 0
      : Math.floor((validToDate.getTime() - Date.now()) / MS_PER_DAY);

    const issuerChain = buildIssuerChain(cert);
    const status = determineStatus(
      authorized,
      authorizationError,
      daysRemaining,
      warningDays
    );

    const certificate: CertificateInfo = {
      subjectCN: pickField(cert.subject?.CN),
      subjectOrg: pickField(cert.subject?.O),
      issuerCN: pickField(cert.issuer?.CN),
      issuerOrg: pickField(cert.issuer?.O),
      validFrom: validFromIso,
      validTo: validToIso,
      daysRemaining,
      serialNumber: cert.serialNumber ?? null,
      fingerprint256: cert.fingerprint256 ?? null,
      subjectAltNames: parseSubjectAltNames(cert.subjectaltname),
      protocol,
      cipher,
      bits: typeof cert.bits === "number" ? cert.bits : null,
      authorized,
      authorizationError,
      authorizationErrorLabel: formatAuthError(authorizationError),
      chainLength: issuerChain.length,
      issuerChain,
    };

    return {
      id: target.id,
      input: target.input,
      host: target.host,
      port: target.port,
      displayHost: target.displayHost,
      resolvedIp,
      status,
      checkedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      certificate,
      error: null,
      errorCode: null,
    };
  } catch (err) {
    const { message, code } = formatNetworkError(
      err instanceof Error ? (err as NodeJS.ErrnoException) : new Error(String(err))
    );

    return {
      id: target.id,
      input: target.input,
      host: target.host,
      port: target.port,
      displayHost: target.displayHost,
      resolvedIp,
      status: "error",
      checkedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      certificate: null,
      error: message,
      errorCode: code,
    };
  }
}
