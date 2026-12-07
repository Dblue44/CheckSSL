import type { SslCheckResult, SslCheckStatus } from "@/types/ssl";

const DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const STATUS_LABELS: Record<SslCheckStatus, string> = {
  queued: "В очереди",
  checking: "Проверка...",
  valid: "Валиден",
  expiring: "Скоро истекает",
  expired: "Просрочен",
  invalid: "Невалиден",
  error: "Ошибка",
};

export function formatDateRu(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return DATE_FORMATTER.format(date);
}

export function formatDateTimeRu(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return DATE_TIME_FORMATTER.format(date);
}

export function formatDaysRemaining(days: number): string {
  const abs = Math.abs(days);
  const mod100 = abs % 100;
  const mod10 = abs % 10;

  let unit = "дней";
  if (mod100 < 11 || mod100 > 14) {
    if (mod10 === 1) unit = "день";
    else if (mod10 >= 2 && mod10 <= 4) unit = "дня";
  }

  if (days < 0) {
    return `истёк ${abs} ${unit} назад`;
  }
  if (days === 0) {
    return "истекает сегодня";
  }
  return `${days} ${unit}`;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (
    str.includes('"') ||
    str.includes(",") ||
    str.includes(";") ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(results: readonly SslCheckResult[]): string {
  const headers = [
    "Домен",
    "Порт",
    "Статус",
    "Осталось дней",
    "Действителен с",
    "Действителен до",
    "Издатель",
    "Владелец (CN)",
    "TLS протокол",
    "IP-адрес",
    "Время ответа (мс)",
    "Ошибка / Причина",
    "Проверено",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (let i = 0; i < results.length; i += 1) {
    const item = results[i];
    const cert = item.certificate;
    const issuer = cert?.issuerOrg || cert?.issuerCN || "";
    const reason = item.error || cert?.authorizationErrorLabel || "";

    rows.push(
      [
        item.host,
        item.port,
        STATUS_LABELS[item.status],
        cert ? cert.daysRemaining : "",
        cert ? cert.validFrom : "",
        cert ? cert.validTo : "",
        issuer,
        cert?.subjectCN ?? "",
        cert?.protocol ?? "",
        item.resolvedIp ?? "",
        item.durationMs ?? "",
        reason,
        item.checkedAt ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  // UTF-8 BOM для корректного открытия кириллицы в Excel
  return `\uFEFF${rows.join("\r\n")}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeExportFilename(ext: "csv" | "json"): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
  ].join("");
  return `ssl-check-${stamp}.${ext}`;
}

export function downloadCsv(results: readonly SslCheckResult[]): void {
  const csv = buildCsvContent(results);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, makeExportFilename("csv"));
}

export function downloadJson(results: readonly SslCheckResult[]): void {
  const json = JSON.stringify(results, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  triggerDownload(blob, makeExportFilename("json"));
}
