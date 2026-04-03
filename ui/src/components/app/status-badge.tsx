import { Badge } from "@/components/ui/badge";
import type { IntegrationStatus, MoneyEventStatus, StreamingTitleStatus, TaskPriority, TaskStatus } from "@/lib/types";

type SupportedStatus = IntegrationStatus | TaskStatus | TaskPriority | MoneyEventStatus | StreamingTitleStatus | "pending";
type ExtendedStatus = SupportedStatus | "active" | "included" | "excluded" | "on_track" | "watch" | "manual" | "synced" | "new" | "planning" | "planned" | "archived";

const styles: Record<ExtendedStatus, { label: string; className: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  connected: {
    label: "Connected",
    className: "bg-primary/12 text-primary border-primary/30",
    variant: "outline",
  },
  not_connected: {
    label: "Not connected",
    className: "bg-muted text-muted-foreground border-border",
    variant: "outline",
  },
  mock: {
    label: "Mock",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    variant: "outline",
  },
  coming_soon: {
    label: "Coming soon",
    className: "bg-muted text-muted-foreground border-border",
    variant: "outline",
  },
  inbox: {
    label: "Inbox",
    className: "bg-muted text-foreground border-border",
    variant: "outline",
  },
  open: {
    label: "Open",
    className: "bg-primary/12 text-primary border-primary/30",
    variant: "outline",
  },
  waiting: {
    label: "Waiting",
    className: "bg-sky-50 text-sky-800 border-sky-200",
    variant: "outline",
  },
  next: {
    label: "Next",
    className: "bg-primary/12 text-primary border-primary/30",
    variant: "outline",
  },
  scheduled: {
    label: "Scheduled",
    className: "bg-sky-50 text-sky-800 border-sky-200",
    variant: "outline",
  },
  done: {
    label: "Done",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    variant: "outline",
  },
  canceled: {
    label: "Canceled",
    className: "bg-rose-50 text-rose-800 border-rose-200",
    variant: "outline",
  },
  low: {
    label: "Low",
    className: "bg-muted text-muted-foreground border-border",
    variant: "outline",
  },
  medium: {
    label: "Medium",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    variant: "outline",
  },
  high: {
    label: "High",
    className: "bg-rose-50 text-rose-800 border-rose-200",
    variant: "outline",
  },
  complete: {
    label: "Complete",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    variant: "outline",
  },
  needs_review: {
    label: "Needs review",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    variant: "outline",
  },
  pending: {
    label: "Pending",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    variant: "outline",
  },
  watchlist: {
    label: "Watchlist",
    className: "bg-violet-50 text-violet-800 border-violet-200",
    variant: "outline",
  },
  in_progress: {
    label: "In progress",
    className: "bg-primary/12 text-primary border-primary/30",
    variant: "outline",
  },
  watched: {
    label: "Watched",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    variant: "outline",
  },
  dropped: {
    label: "Dropped",
    className: "bg-rose-50 text-rose-800 border-rose-200",
    variant: "outline",
  },
  active: {
    label: "Active",
    className: "bg-primary/12 text-primary border-primary/30",
    variant: "outline",
  },
  included: {
    label: "Included",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    variant: "outline",
  },
  excluded: {
    label: "Excluded",
    className: "bg-muted text-muted-foreground border-border",
    variant: "outline",
  },
  on_track: {
    label: "On track",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    variant: "outline",
  },
  watch: {
    label: "Needs attention",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    variant: "outline",
  },
  manual: {
    label: "Manual",
    className: "bg-background text-foreground border-border",
    variant: "outline",
  },
  synced: {
    label: "Synced",
    className: "bg-sky-50 text-sky-800 border-sky-200",
    variant: "outline",
  },
  new: {
    label: "New",
    className: "bg-muted text-muted-foreground border-border",
    variant: "outline",
  },
  planning: {
    label: "Planning",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    variant: "outline",
  },
  planned: {
    label: "Planned",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    variant: "outline",
  },
  archived: {
    label: "Archived",
    className: "bg-background text-muted-foreground border-border",
    variant: "outline",
  },
};

export function StatusBadge({ status }: { status: ExtendedStatus }) {
  const style = styles[status];

  return (
    <Badge variant={style.variant} className={style.className}>
      {style.label}
    </Badge>
  );
}
