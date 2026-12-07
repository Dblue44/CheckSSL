"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { CertificateDialog } from "@/components/ssl/certificate-dialog";
import { ResultsTable } from "@/components/ssl/results-table";
import {
  StatsCards,
  type FilterTab,
  type SslSummaryStats,
} from "@/components/ssl/stats-cards";
import { runWithConcurrency } from "@/lib/queue";
import { loadDraft, saveDraft } from "@/lib/storage";
import { parseUrlList } from "@/lib/url-parser";
import type {
  ParsedTarget,
  SslCheckApiResponse,
  SslCheckResult,
} from "@/types/ssl";

const EXAMPLE_URLS = [
  "https://vercel.com",
  "https://github.com",
  "https://cloudflare.com",
  "expired.badssl.com",
  "self-signed.badssl.com",
  "wrong.host.badssl.com",
].join("\n");

const WARNING_DAYS_OPTIONS = [7, 14, 30, 60, 90] as const;
const CONCURRENCY_OPTIONS = [2, 5, 8, 10] as const;

async function requestSslCheck(
  target: ParsedTarget,
  warningDays: number,
  signal?: AbortSignal
): Promise<SslCheckResult> {
  try {
    const response = await fetch("/api/check-ssl", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: target.displayHost,
        warningDays,
      }),
      signal,
    });

    if (!response.ok) {
      let message = `Ошибка сервера (${response.status})`;
      try {
        const body = (await response.json()) as { error?: string };
        if (body.error) message = body.error;
      } catch {
        // Оставляем сообщение по умолчанию
      }

      return {
        id: target.id,
        input: target.input,
        host: target.host,
        port: target.port,
        displayHost: target.displayHost,
        resolvedIp: null,
        status: "error",
        checkedAt: new Date().toISOString(),
        durationMs: null,
        certificate: null,
        error: message,
        errorCode: `HTTP_${response.status}`,
      };
    }

    const data = (await response.json()) as SslCheckApiResponse;
    return {
      ...data,
      input: target.input,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }

    return {
      id: target.id,
      input: target.input,
      host: target.host,
      port: target.port,
      displayHost: target.displayHost,
      resolvedIp: null,
      status: "error",
      checkedAt: new Date().toISOString(),
      durationMs: null,
      certificate: null,
      error: "Сетевая ошибка при обращении к API проверки",
      errorCode: "FETCH_ERROR",
    };
  }
}

export function SslCheckerApp() {
  const [urlsText, setUrlsText] = useState("");
  const [warningDays, setWarningDays] = useState(30);
  const [concurrency, setConcurrency] = useState(5);
  const [results, setResults] = useState<SslCheckResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasHydratedDraft, setHasHydratedDraft] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const draft = loadDraft();
    if (draft) {
      setUrlsText(draft.urlsText);
      setWarningDays(draft.warningDays);
      setConcurrency(draft.concurrency);
    }
    setHasHydratedDraft(true);
  }, []);

  useEffect(() => {
    if (!hasHydratedDraft) return;
    const timer = setTimeout(() => {
      saveDraft({ urlsText, warningDays, concurrency });
    }, 300);
    return () => clearTimeout(timer);
  }, [urlsText, warningDays, concurrency, hasHydratedDraft]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const parsedInput = useMemo(() => parseUrlList(urlsText), [urlsText]);

  const stats: SslSummaryStats = useMemo(() => {
    let completed = 0;
    let valid = 0;
    let expiring = 0;
    let expired = 0;
    let invalid = 0;
    let error = 0;

    for (let i = 0; i < results.length; i += 1) {
      const status = results[i].status;
      if (status !== "queued" && status !== "checking") {
        completed += 1;
      }
      if (status === "valid") valid += 1;
      else if (status === "expiring") expiring += 1;
      else if (status === "expired") expired += 1;
      else if (status === "invalid") invalid += 1;
      else if (status === "error") error += 1;
    }

    return {
      total: results.length,
      completed,
      valid,
      expiring,
      expired,
      invalid,
      error,
    };
  }, [results]);

  const selectedResult = useMemo(() => {
    if (!selectedId) return null;
    return results.find((item) => item.id === selectedId) ?? null;
  }, [results, selectedId]);

  const progressPercent =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  const handleStartCheck = useCallback(async () => {
    const { targets } = parsedInput;
    if (targets.length === 0) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsRunning(true);
    setActiveFilter("all");
    setSelectedId(null);

    setResults(
      targets.map((target) => ({
        id: target.id,
        input: target.input,
        host: target.host,
        port: target.port,
        displayHost: target.displayHost,
        resolvedIp: null,
        status: "queued",
        checkedAt: null,
        durationMs: null,
        certificate: null,
        error: null,
        errorCode: null,
      }))
    );

    try {
      await runWithConcurrency(
        targets,
        concurrency,
        async (target) => {
          if (controller.signal.aborted) return;

          setResults((prev) =>
            prev.map((item) =>
              item.id === target.id ? { ...item, status: "checking" } : item
            )
          );

          try {
            const checkResult = await requestSslCheck(
              target,
              warningDays,
              controller.signal
            );

            if (controller.signal.aborted) return;

            setResults((prev) =>
              prev.map((item) => (item.id === target.id ? checkResult : item))
            );
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
          }
        },
        controller.signal
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsRunning(false);
      }
    }
  }, [parsedInput, concurrency, warningDays]);

  const handleStopCheck = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsRunning(false);
    setResults((prev) =>
      prev.map((item) =>
        item.status === "checking" || item.status === "queued"
          ? {
              ...item,
              status: "error",
              error: "Проверка остановлена пользователем",
              errorCode: "ABORTED",
            }
          : item
      )
    );
  }, []);

  const handleRecheckOne = useCallback(
    async (itemToCheck: SslCheckResult) => {
      const target: ParsedTarget = {
        id: itemToCheck.id,
        input: itemToCheck.input,
        host: itemToCheck.host,
        port: itemToCheck.port,
        displayHost: itemToCheck.displayHost,
      };

      setResults((prev) =>
        prev.map((item) =>
          item.id === target.id
            ? {
                ...item,
                status: "checking",
                error: null,
                errorCode: null,
              }
            : item
        )
      );

      const updated = await requestSslCheck(target, warningDays);
      setResults((prev) =>
        prev.map((item) => (item.id === target.id ? updated : item))
      );
    },
    [warningDays]
  );

  const handleFileImport = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        setUrlsText((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
      } catch {
        // Игнорируем ошибку чтения файла
      }
    },
    []
  );

  const handleSelectResult = useCallback((item: SslCheckResult) => {
    setSelectedId(item.id);
  }, []);

  return (
    <div className="app-shell min-h-screen overflow-x-clip">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm shadow-primary/20">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight tracking-tight">
                Check<span className="text-primary">SSL</span>
              </h1>
              <p className="text-xs text-muted-foreground">
                Проверка SSL-сертификатов
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant="outline" className="hidden border-primary/15 bg-primary/5 font-mono text-xs text-primary sm:inline-flex">
              TLS / X.509 · SNI
            </Badge>
            <AnimatedThemeToggler />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <section aria-labelledby="page-title" className="flex flex-col items-start gap-3 pb-1">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/15 bg-card/80 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles aria-hidden="true" className="size-3.5" />
            Немного заботы о ваших сайтах
          </span>
          <h2 id="page-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Сертификаты <span className="text-primary">под контролем</span>
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            Проверьте SSL-сертификаты ваших сайтов и узнайте, какие из них пора продлить.
          </p>
        </section>
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>Список сайтов для проверки</CardTitle>
                <CardDescription>
                  Введите домены или URL по одному в строке, через запятую или
                  пробел. Поддерживаются кастомные порты (например,{" "}
                  <span className="font-mono">example.com:8443</span>).
                </CardDescription>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRunning}
                  onClick={() => setUrlsText(EXAMPLE_URLS)}
                >
                  <Sparkles className="size-3.5" />
                  Пример
                </Button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.csv,.list"
                  className="hidden"
                  onChange={handleFileImport}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRunning}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="size-3.5" />
                  Импорт файла
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isRunning || (!urlsText && results.length === 0)}
                  onClick={() => {
                    setUrlsText("");
                    setResults([]);
                    setSelectedId(null);
                  }}
                >
                  <Trash2 className="size-3.5" />
                  Очистить
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <Textarea
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              disabled={isRunning}
              rows={6}
              placeholder={
                "https://example.com\ngithub.com\nhttps://api.example.org:8443/health"
              }
              aria-label="Список сайтов для проверки"
              className="min-h-40 rounded-lg bg-background/70 p-3 font-mono text-xs sm:text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="secondary" className="tabular-nums">
                  К проверке: {parsedInput.targets.length}
                </Badge>
                {parsedInput.duplicatesRemoved > 0 ? (
                  <Badge variant="outline" className="tabular-nums">
                    Удалено дубликатов: {parsedInput.duplicatesRemoved}
                  </Badge>
                ) : null}
                {parsedInput.invalidLines.length > 0 ? (
                  <Badge
                    variant="destructive"
                    className="tabular-nums"
                  >
                    Пропущено некорректных: {parsedInput.invalidLines.length}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="expiry-warning-days" className="text-xs text-muted-foreground">
                    Скоро истекает, если осталось до:
                  </label>
                  <Select
                    value={String(warningDays)}
                    disabled={isRunning}
                    onValueChange={(val) => {
                      if (val) setWarningDays(Number(val));
                    }}
                  >
                    <SelectTrigger id="expiry-warning-days" size="sm" className="w-24" aria-describedby="expiry-warning-hint">
                      <SelectValue>{warningDays} дн.</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {WARNING_DAYS_OPTIONS.map((days) => (
                        <SelectItem key={days} value={String(days)}>
                          {days} дн.
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Потоков:</span>
                  <Select
                    value={String(concurrency)}
                    disabled={isRunning}
                    onValueChange={(val) => {
                      if (val) setConcurrency(Number(val));
                    }}
                  >
                    <SelectTrigger size="sm" className="w-20">
                      <SelectValue>{concurrency}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {CONCURRENCY_OPTIONS.map((count) => (
                        <SelectItem key={count} value={String(count)}>
                          {count}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <p id="expiry-warning-hint" className="text-xs leading-relaxed text-muted-foreground">
              При следующей проверке сертификаты с остатком до {warningDays} дн. включительно получат отметку «Скоро истекает».
            </p>

            {parsedInput.invalidLines.length > 0 ? (
              <Alert>
                <AlertTriangle className="size-4" />
                <AlertTitle>Некоторые строки не распознаны как URL</AlertTitle>
                <AlertDescription className="font-mono text-xs">
                  {parsedInput.invalidLines.slice(0, 6).join(", ")}
                  {parsedInput.invalidLines.length > 6
                    ? ` и ещё ${parsedInput.invalidLines.length - 6}`
                    : ""}
                </AlertDescription>
              </Alert>
            ) : null}

            {isRunning ? (
              <Progress value={progressPercent}>
                <ProgressLabel>
                  Проверка сертификатов ({stats.completed} из {stats.total})
                </ProgressLabel>
                <ProgressValue />
              </Progress>
            ) : null}
          </CardContent>

          <CardFooter className="flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
            <span className="text-xs text-muted-foreground">
              Проверяем до {concurrency} сайтов одновременно. Результаты появятся ниже.
            </span>

            {isRunning ? (
              <Button
                type="button"
                variant="destructive"
                onClick={handleStopCheck}
              >
                <Square className="size-4" />
                Остановить
              </Button>
            ) : (
              <Button
                type="button"
                className="h-10 rounded-lg px-5 shadow-sm shadow-primary/20"
                disabled={parsedInput.targets.length === 0}
                onClick={handleStartCheck}
              >
                <Play className="size-4" />
                Проверить сертификаты
              </Button>
            )}
          </CardFooter>
        </Card>

        {results.length > 0 ? (
          <>
            <StatsCards
              stats={stats}
              warningDays={warningDays}
              activeFilter={activeFilter}
              onSelectFilter={setActiveFilter}
            />

            <ResultsTable
              results={results}
              stats={stats}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              onSelectResult={handleSelectResult}
              onRecheckOne={handleRecheckOne}
              isRunningAll={isRunning}
            />
          </>
        ) : null}
      </main>

      <CertificateDialog
        result={selectedResult}
        open={selectedResult !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      />
    </div>
  );
}
