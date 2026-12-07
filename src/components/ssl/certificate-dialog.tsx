"use client";

import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Shield,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { SslStatusBadge } from "@/components/ssl/status-badge";
import { formatDateTimeRu, formatDaysRemaining } from "@/lib/export";
import type { SslCheckResult } from "@/types/ssl";

interface CertificateDialogProps {
  result: SslCheckResult | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-[160px_1fr] sm:gap-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={
          mono
            ? "break-all font-mono text-xs text-foreground"
            : "break-words text-sm text-foreground"
        }
      >
        {value || "—"}
      </span>
    </div>
  );
}

export function CertificateDialog({
  result,
  open,
  onOpenChange,
}: CertificateDialogProps) {
  const [copiedFingerprint, setCopiedFingerprint] = useState(false);

  if (!result) return null;

  const cert = result.certificate;

  async function handleCopyFingerprint() {
    if (!cert?.fingerprint256) return;
    try {
      await navigator.clipboard.writeText(cert.fingerprint256);
      setCopiedFingerprint(true);
      setTimeout(() => setCopiedFingerprint(false), 1800);
    } catch {
      // Игнорируем отказ буфера обмена
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle className="font-mono text-base">
              {result.displayHost}
            </DialogTitle>
            <SslStatusBadge status={result.status} />
          </div>
          <DialogDescription>
            {result.resolvedIp ? `IP: ${result.resolvedIp} · ` : ""}
            {result.durationMs !== null ? `Ответ: ${result.durationMs} мс · ` : ""}
            {result.checkedAt ? `Проверено: ${formatDateTimeRu(result.checkedAt)}` : ""}
          </DialogDescription>
        </DialogHeader>

        {result.error ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Ошибка проверки</AlertTitle>
            <AlertDescription>
              {result.error}
              {result.errorCode ? ` (${result.errorCode})` : ""}
            </AlertDescription>
          </Alert>
        ) : null}

        {cert && !cert.authorized && cert.authorizationErrorLabel ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>Сертификат не прошёл проверку доверия</AlertTitle>
            <AlertDescription>
              {cert.authorizationErrorLabel}
              {cert.authorizationError &&
              cert.authorizationError !== cert.authorizationErrorLabel
                ? ` (${cert.authorizationError})`
                : ""}
            </AlertDescription>
          </Alert>
        ) : null}

        {cert ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
              <div>
                <div className="text-xs text-muted-foreground">Осталось</div>
                <div className="mt-0.5 text-sm font-semibold">
                  {formatDaysRemaining(cert.daysRemaining)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">
                  Действителен с
                </div>
                <div className="mt-0.5 text-sm font-medium">
                  {formatDateTimeRu(cert.validFrom)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">
                  Действителен до
                </div>
                <div className="mt-0.5 text-sm font-medium">
                  {formatDateTimeRu(cert.validTo)}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Shield className="size-3.5" />
                <span>Владелец и издатель</span>
              </div>
              <DetailRow label="Владелец (CN)" value={cert.subjectCN} mono />
              <DetailRow label="Организация" value={cert.subjectOrg} />
              <DetailRow label="Издатель (CN)" value={cert.issuerCN} />
              <DetailRow label="Центр сертификации (O)" value={cert.issuerOrg} />
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <KeyRound className="size-3.5" />
                <span>Параметры TLS и идентификаторы</span>
              </div>
              <DetailRow
                label="Протокол / Шифр"
                value={
                  cert.protocol
                    ? `${cert.protocol}${cert.cipher ? ` · ${cert.cipher}` : ""}`
                    : cert.cipher
                }
                mono
              />
              <DetailRow
                label="Размер ключа"
                value={cert.bits ? `${cert.bits} bit` : null}
              />
              <DetailRow
                label="Серийный номер"
                value={cert.serialNumber}
                mono
              />
              <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-[160px_1fr] sm:gap-3">
                <span className="text-xs text-muted-foreground">
                  SHA-256 отпечаток
                </span>
                <div className="flex items-start gap-2">
                  <span className="break-all font-mono text-xs text-foreground">
                    {cert.fingerprint256 || "—"}
                  </span>
                  {cert.fingerprint256 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={handleCopyFingerprint}
                      aria-label="Скопировать SHA-256 отпечаток"
                    >
                      {copiedFingerprint ? (
                        <Check className="size-3 text-emerald-600" />
                      ) : (
                        <Copy className="size-3" />
                      )}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {cert.issuerChain.length > 0 ? (
              <>
                <Separator />
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Link2 className="size-3.5" />
                    <span>Цепочка сертификатов ({cert.chainLength})</span>
                  </div>
                  <ol className="flex flex-col gap-1 text-xs">
                    {cert.issuerChain.map((entry, idx) => (
                      <li
                        key={`${entry}-${idx}`}
                        className="flex items-center gap-2 font-mono"
                      >
                        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground">
                          {idx + 1}
                        </span>
                        <span className="truncate">{entry}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </>
            ) : null}

            {cert.subjectAltNames.length > 0 ? (
              <>
                <Separator />
                <div className="flex flex-col gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Альтернативные имена (SAN · {cert.subjectAltNames.length})
                  </div>
                  <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                    {cert.subjectAltNames.map((san) => (
                      <Badge
                        key={san}
                        variant="secondary"
                        className="font-mono text-[11px]"
                      >
                        {san}
                      </Badge>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        <DialogFooter showCloseButton>
          <a
            href={`https://${result.displayHost}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button type="button" variant="outline">
              <ExternalLink className="size-4" />
              Открыть сайт
            </Button>
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
