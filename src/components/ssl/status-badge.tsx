"use client";

import {
  AlertTriangle,
  Clock,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/lib/export";
import type { SslCheckStatus } from "@/types/ssl";

interface SslStatusBadgeProps {
  status: SslCheckStatus;
}

const STATUS_STYLES: Record<SslCheckStatus, string> = {
  valid:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  expiring:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  expired:
    "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  invalid:
    "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
  error:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  checking:
    "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  queued:
    "border-border bg-muted text-muted-foreground",
};

export function SslStatusBadge({ status }: SslStatusBadgeProps) {
  return (
    <Badge variant="outline" className={STATUS_STYLES[status]}>
      {status === "valid" ? <ShieldCheck className="size-3.5" /> : null}
      {status === "expiring" ? <AlertTriangle className="size-3.5" /> : null}
      {status === "expired" ? <ShieldX className="size-3.5" /> : null}
      {status === "invalid" ? <ShieldAlert className="size-3.5" /> : null}
      {status === "error" ? <XCircle className="size-3.5" /> : null}
      {status === "checking" ? (
        <span className="inline-flex animate-spin">
          <Loader2 className="size-3.5" />
        </span>
      ) : null}
      {status === "queued" ? <Clock className="size-3.5" /> : null}
      <span>{STATUS_LABELS[status]}</span>
    </Badge>
  );
}
