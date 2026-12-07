"use client";

import { memo } from "react";
import {
  AlertTriangle,
  Globe,
  ShieldCheck,
  ShieldX,
  XCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ValidCardFlowers } from "@/components/ssl/valid-card-flowers";
import { cn } from "@/lib/utils";

export type FilterTab = "all" | "valid" | "expiring" | "problems" | "error";

export interface SslSummaryStats {
  total: number;
  completed: number;
  valid: number;
  expiring: number;
  expired: number;
  invalid: number;
  error: number;
}

interface StatsCardsProps {
  stats: SslSummaryStats;
  warningDays: number;
  activeFilter: FilterTab;
  onSelectFilter: (filter: FilterTab) => void;
}

export const StatsCards = memo(function StatsCards({
  stats,
  warningDays,
  activeFilter,
  onSelectFilter,
}: StatsCardsProps) {
  const problemsCount = stats.expired + stats.invalid;

  const items: Array<{
    key: FilterTab;
    label: string;
    value: number;
    hint: string;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      key: "all",
      label: "Всего сайтов",
      value: stats.total,
      hint: `Проверено: ${stats.completed}`,
      icon: <Globe className="size-4 text-muted-foreground" />,
      accentClass: "text-foreground",
    },
    {
      key: "valid",
      label: "Валидные",
      value: stats.valid,
      hint: `Срок > ${warningDays} дн.`,
      icon: <ShieldCheck className="size-4 text-emerald-600" />,
      accentClass: "text-emerald-600 dark:text-emerald-400",
    },
    {
      key: "expiring",
      label: "Скоро истекают",
      value: stats.expiring,
      hint: `Осталось ≤ ${warningDays} дн.`,
      icon: <AlertTriangle className="size-4 text-amber-600" />,
      accentClass: "text-amber-600 dark:text-amber-400",
    },
    {
      key: "problems",
      label: "Просрочен / Невалиден",
      value: problemsCount,
      hint: `Просрочено: ${stats.expired}, цепочка: ${stats.invalid}`,
      icon: <ShieldX className="size-4 text-red-600" />,
      accentClass: "text-red-600 dark:text-red-400",
    },
    {
      key: "error",
      label: "Ошибки доступа",
      value: stats.error,
      hint: "DNS / таймаут / порт",
      icon: <XCircle className="size-4 text-rose-600" />,
      accentClass: "text-rose-600 dark:text-rose-400",
    },
  ];

  return (
    <div className="relative isolate grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => {
        const isActive = activeFilter === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelectFilter(item.key)}
            aria-pressed={isActive}
            className="relative text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            {item.key === "valid" ? <ValidCardFlowers active={isActive} /> : null}
            <Card
              size="sm"
              className={cn(
                "relative z-10 h-full transition-colors hover:bg-muted",
                isActive ? "ring-2 ring-primary" : ""
              )}
            >
              <CardContent className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {item.label}
                  </span>
                  {item.icon}
                </div>
                <div
                  className={cn(
                    "text-2xl font-semibold tracking-tight tabular-nums",
                    item.accentClass
                  )}
                >
                  {item.value}
                </div>
                <span className="truncate text-xs text-muted-foreground">
                  {item.hint}
                </span>
              </CardContent>
            </Card>
          </button>
        );
      })}
    </div>
  );
});
