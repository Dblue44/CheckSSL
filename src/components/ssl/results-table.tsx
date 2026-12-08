"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import {
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Info,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { FilterTab, SslSummaryStats } from "@/components/ssl/stats-cards";
import { SslStatusBadge } from "@/components/ssl/status-badge";
import {
  downloadCsv,
  downloadJson,
  formatDateRu,
  formatDateTimeRu,
  formatDaysRemaining,
} from "@/lib/export";
import { cn } from "@/lib/utils";
import type { SslCheckResult, SslCheckStatus } from "@/types/ssl";

type SortKey = "expiry" | "status" | "host" | "duration";

const SORT_LABELS: Record<SortKey, string> = {
  expiry: "По сроку (сначала критичные)",
  status: "По статусу",
  host: "По домену (А–Я)",
  duration: "По времени ответа",
};

const STATUS_PRIORITY: Record<SslCheckStatus, number> = {
  expired: 0,
  invalid: 1,
  error: 2,
  expiring: 3,
  checking: 4,
  queued: 5,
  valid: 6,
};

interface ResultsTableProps {
  results: SslCheckResult[];
  stats: SslSummaryStats;
  activeFilter: FilterTab;
  onFilterChange: (filter: FilterTab) => void;
  onSelectResult: (result: SslCheckResult) => void;
  onRecheckOne: (item: SslCheckResult) => void;
  isRunningAll: boolean;
}

interface ResultRowProps {
  item: SslCheckResult;
  onSelect: (result: SslCheckResult) => void;
  onRecheck: (item: SslCheckResult) => void;
  isRunningAll: boolean;
}

const ResultRow = memo(function ResultRow({
  item,
  onSelect,
  onRecheck,
  isRunningAll,
}: ResultRowProps) {
  const cert = item.certificate;
  const issuer = cert?.issuerOrg || cert?.issuerCN || null;
  const isBusy = item.status === "checking" || item.status === "queued";

  const daysColorClass =
    !cert
      ? "text-muted-foreground"
      : cert.daysRemaining <= 0
        ? "font-semibold text-red-600 dark:text-red-400"
        : item.status === "expiring"
          ? "font-semibold text-amber-600 dark:text-amber-400"
          : "text-foreground";

  return (
    <TableRow
      className="cursor-pointer [content-visibility:auto]"
      onClick={() => onSelect(item)}
    >
      <TableCell className="max-w-[240px]">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-mono text-xs font-medium text-foreground">
              {item.displayHost}
            </span>
            <a
              href={`https://${item.displayHost}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
              aria-label={`Открыть ${item.displayHost}`}
            >
              <ExternalLink className="size-3" />
            </a>
          </div>
          {item.resolvedIp ? (
            <span className="font-mono text-[11px] text-muted-foreground">
              {item.resolvedIp}
            </span>
          ) : null}
        </div>
      </TableCell>

      <TableCell>
        <div className="flex min-w-0 flex-col items-start gap-0.5">
          <SslStatusBadge status={item.status} />
          {item.error ? (
            <span className="max-w-full truncate text-[11px] text-destructive">
              {item.error}
            </span>
          ) : cert && !cert.authorized && cert.authorizationErrorLabel ? (
            <span className="max-w-full truncate text-[11px] text-orange-600 dark:text-orange-400">
              {cert.authorizationErrorLabel}
            </span>
          ) : null}
        </div>
      </TableCell>

      <TableCell className={cn("tabular-nums", daysColorClass)}>
        {cert ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="block truncate underline decoration-dotted underline-offset-4" />
              }
            >
              {cert.daysRemaining} дн.
            </TooltipTrigger>
            <TooltipContent>
              {formatDaysRemaining(cert.daysRemaining)}
              <br />
              Действует с {formatDateTimeRu(cert.validFrom)} до{" "}
              {formatDateTimeRu(cert.validTo)}
            </TooltipContent>
          </Tooltip>
        ) : (
          "—"
        )}
      </TableCell>

      <TableCell className="tabular-nums text-muted-foreground">
        {cert ? formatDateRu(cert.validTo) : "—"}
      </TableCell>

      <TableCell className="max-w-[200px]">
        <span className="block truncate text-xs text-muted-foreground">
          {issuer || "—"}
        </span>
      </TableCell>

      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
        <div className="flex flex-col">
          <span>{cert?.protocol || "—"}</span>
          {item.durationMs !== null ? (
            <span className="text-[11px]">{item.durationMs} мс</span>
          ) : null}
        </div>
      </TableCell>

      <TableCell
        className="text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={isRunningAll || isBusy}
                  onClick={() => onRecheck(item)}
                  aria-label={`Перепроверить ${item.displayHost}`}
                />
              }
            >
              <RefreshCw className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>Перепроверить</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onSelect(item)}
                  aria-label={`Подробности ${item.displayHost}`}
                />
              }
            >
              <Info className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>Детали сертификата</TooltipContent>
          </Tooltip>
        </div>
      </TableCell>
    </TableRow>
  );
});

export function ResultsTable({
  results,
  stats,
  activeFilter,
  onFilterChange,
  onSelectResult,
  onRecheckOne,
  isRunningAll,
}: ResultsTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("expiry");
  const deferredQuery = useDeferredValue(searchQuery);

  const filteredAndSorted = useMemo(() => {
    const query = deferredQuery.trim().toLowerCase();

    const filtered = results.filter((item) => {
      if (activeFilter === "valid" && item.status !== "valid") return false;
      if (activeFilter === "expiring" && item.status !== "expiring") return false;
      if (
        activeFilter === "problems" &&
        item.status !== "expired" &&
        item.status !== "invalid"
      ) {
        return false;
      }
      if (activeFilter === "error" && item.status !== "error") return false;

      if (!query) return true;

      const haystack = [
        item.displayHost,
        item.host,
        item.resolvedIp ?? "",
        item.certificate?.issuerOrg ?? "",
        item.certificate?.issuerCN ?? "",
        item.certificate?.subjectCN ?? "",
        item.error ?? "",
        item.certificate?.authorizationErrorLabel ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    return filtered.toSorted((a, b) => {
      if (sortBy === "host") {
        return a.displayHost.localeCompare(b.displayHost);
      }

      if (sortBy === "duration") {
        const da = a.durationMs ?? Number.MAX_SAFE_INTEGER;
        const db = b.durationMs ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      }

      if (sortBy === "status") {
        const pa = STATUS_PRIORITY[a.status];
        const pb = STATUS_PRIORITY[b.status];
        if (pa !== pb) return pa - pb;
        return a.displayHost.localeCompare(b.displayHost);
      }

      // sortBy === "expiry": критичные (просроченные/ошибки/скоро истекают) выше
      const da = a.certificate?.daysRemaining;
      const db = b.certificate?.daysRemaining;
      if (da !== undefined && db !== undefined) {
        if (da !== db) return da - db;
        return a.displayHost.localeCompare(b.displayHost);
      }
      if (da !== undefined) return -1;
      if (db !== undefined) return 1;
      return STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    });
  }, [results, activeFilter, deferredQuery, sortBy]);

  const problemsCount = stats.expired + stats.invalid;

  return (
    <Card size="sm" className="gap-0 py-0">
      <CardHeader className="gap-2 border-b py-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle className="flex flex-wrap items-center gap-2">
            <span>Результаты проверки</span>
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              ({filteredAndSorted.length} из {results.length})
            </span>
          </CardTitle>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:flex sm:flex-wrap">
            <div className="relative col-span-2 w-full sm:w-48">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по домену, CA..."
                aria-label="Поиск по домену или издателю сертификата"
                className="pl-8"
              />
            </div>

            <Select
              value={sortBy}
              onValueChange={(value) => {
                if (value) setSortBy(value as SortKey);
              }}
            >
              <SelectTrigger className="w-full min-w-0 sm:w-[215px]" aria-label="Сортировка результатов">
                <SelectValue>{SORT_LABELS[sortBy]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expiry">{SORT_LABELS.expiry}</SelectItem>
                <SelectItem value="status">{SORT_LABELS.status}</SelectItem>
                <SelectItem value="host">{SORT_LABELS.host}</SelectItem>
                <SelectItem value="duration">{SORT_LABELS.duration}</SelectItem>
              </SelectContent>
            </Select>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={results.length === 0}
                  />
                }
              >
                <Download className="size-4" />
                <span>Экспорт</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Все результаты ({results.length})</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => downloadCsv(results)}>
                  <FileSpreadsheet className="size-4" />
                  <span>Скачать CSV (Excel)</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => downloadJson(results)}>
                  <FileJson className="size-4" />
                  <span>Скачать JSON</span>
                </DropdownMenuItem>
                {filteredAndSorted.length !== results.length &&
                filteredAndSorted.length > 0 ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>
                      Текущий фильтр ({filteredAndSorted.length})
                    </DropdownMenuLabel>
                    <DropdownMenuItem
                      onClick={() => downloadCsv(filteredAndSorted)}
                    >
                      <FileSpreadsheet className="size-4" />
                      <span>Отфильтрованные в CSV</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => downloadJson(filteredAndSorted)}
                    >
                      <FileJson className="size-4" />
                      <span>Отфильтрованные в JSON</span>
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <Tabs
          value={activeFilter}
          onValueChange={(val) => {
            if (typeof val === "string") {
              onFilterChange(val as FilterTab);
            }
          }}
        >
          <TabsList className="max-w-full flex-wrap justify-start gap-1 group-data-horizontal/tabs:h-auto [&>[data-slot=tabs-trigger]]:h-7 [&>[data-slot=tabs-trigger]]:flex-none [&>[data-slot=tabs-trigger]]:text-xs">
            <TabsTrigger value="all">Все ({stats.total})</TabsTrigger>
            <TabsTrigger value="valid">Валидные ({stats.valid})</TabsTrigger>
            <TabsTrigger value="expiring">
              Скоро истекают ({stats.expiring})
            </TabsTrigger>
            <TabsTrigger value="problems">
              Проблемы ({problemsCount})
            </TabsTrigger>
            <TabsTrigger value="error">Ошибки ({stats.error})</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>

      <CardContent className="p-0">
        {filteredAndSorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 px-3 py-6 text-center text-sm text-muted-foreground">
            <span>Нет результатов по выбранному фильтру</span>
            {searchQuery ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => setSearchQuery("")}
              >
                Сбросить поиск
              </Button>
            ) : null}
          </div>
        ) : (
          <Table className="min-w-[920px] table-fixed text-xs [&_td]:px-3 [&_td]:py-1.5 [&_th]:h-8 [&_th]:px-3">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[20%]" />
              <col className="w-[9%]" />
              <col className="w-[11%]" />
              <col className="w-[15%]" />
              <col className="w-[13%]" />
              <col className="w-[10%]" />
            </colgroup>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead>Домен</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead>Осталось</TableHead>
                <TableHead>Истекает</TableHead>
                <TableHead>Издатель (CA)</TableHead>
                <TableHead>TLS / Задержка</TableHead>
                <TableHead className="text-right">Действия</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSorted.map((item) => (
                <ResultRow
                  key={item.id}
                  item={item}
                  onSelect={onSelectResult}
                  onRecheck={onRecheckOne}
                  isRunningAll={isRunningAll}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
