"use client";

import { Check } from "lucide-react";
import {
  APPLICATION_STATUSES,
  STATUS_LABELS,
  type ApplicationStatus,
} from "@/lib/status";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { BOARD_COLUMN_STYLES } from "./board-theme";

interface MoveStageSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company: string;
  currentStatus: ApplicationStatus;
  stageCounts: Record<ApplicationStatus, number>;
  visibleStatuses?: readonly ApplicationStatus[];
  onSelectStage: (stage: ApplicationStatus) => void;
}

export function MoveStageSheet({
  open,
  onOpenChange,
  company,
  currentStatus,
  stageCounts,
  visibleStatuses = APPLICATION_STATUSES,
  onSelectStage,
}: MoveStageSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" aria-label="Move application to another stage">
        <SheetHeader>
          <SheetTitle>Move to</SheetTitle>
          <SheetDescription className="truncate">{company}</SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-col gap-1.5" role="list">
          {visibleStatuses.map((stage) => {
            const isCurrent = stage === currentStatus;
            const theme = BOARD_COLUMN_STYLES[stage];

            return (
              <button
                key={stage}
                type="button"
                disabled={isCurrent}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => {
                  if (isCurrent) return;
                  onOpenChange(false);
                  onSelectStage(stage);
                }}
                className={cn(
                  "flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
                  isCurrent
                    ? "cursor-default border-[#EFECE3] bg-[#FAF7F0] text-[#111827]"
                    : "cursor-pointer border-[#EFECE3] bg-white text-[#111827] hover:bg-[#FAF7F0] active:bg-[#FAF7F0]"
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={cn("h-2.5 w-2.5 shrink-0 rounded-full", theme.dot)}
                  />
                  <span className="truncate text-sm font-semibold">
                    {STATUS_LABELS[stage]}
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-2">
                  <span
                    className={cn(
                      "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-bold",
                      theme.countBg
                    )}
                  >
                    {stageCounts[stage]}
                  </span>
                  {isCurrent && (
                    <Check
                      className="h-4 w-4 text-[#1D4ED8]"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
