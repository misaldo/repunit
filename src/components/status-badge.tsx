import { BadgeCheck, Clock } from "lucide-react";
import { STATUS_META, type LiftStatus } from "@/lib/lifts";
import { cn } from "@/lib/utils";

const TONE = {
  verified: "text-success border-success/40 bg-success/10",
  pending: "text-muted-foreground border-border bg-muted",
};
const ICON = { verified: BadgeCheck, pending: Clock };

export function StatusBadge({ status, className }: { status: LiftStatus; className?: string }) {
  const m = STATUS_META[status] ?? STATUS_META.PENDING;
  const Icon = ICON[m.tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider", TONE[m.tone], className)}>
      <Icon className="h-3 w-3" />
      {m.label}
    </span>
  );
}
