"use client";

import { useDroppable } from "@dnd-kit/core";
import { HelpCircle } from "lucide-react";
import type { ApplicationWithConfidence } from "@/lib/db/queries";
import type { DatedStage } from "@/lib/stageEventDate";
import { STATUS_LABELS, type ApplicationStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { BOARD_COLUMN_STYLES } from "./board-theme";
import { KanbanCard } from "./kanban-card";

interface KanbanColumnProps {
  status: ApplicationStatus;
  applications: ApplicationWithConfidence[];
  mobileView?: "horizontal" | "vertical";
  showLeftoverStudentNote?: boolean;
  moveTargetId?: string | null;
  onOpenMoveMenu?: (applicationId: string) => void;
  onManualMove: (applicationId: string, toStatus: ApplicationStatus) => void;
  onDelete: (applicationId: string) => Promise<void>;
  onEditStageDate: (applicationId: string, stage: DatedStage) => void;
}

export function KanbanColumn({
  status,
  applications,
  mobileView = "horizontal",
  showLeftoverStudentNote = false,
  moveTargetId = null,
  onOpenMoveMenu,
  onManualMove,
  onDelete,
  onEditStageDate,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const theme = BOARD_COLUMN_STYLES[status];

  return (
    <div
      ref={setNodeRef}
      aria-label={`${STATUS_LABELS[status]} column`}
      className={cn(
        "stage-column flex min-h-[440px] flex-col gap-2.5 rounded-2xl p-1.5 transition-all duration-300 max-md:min-w-0",
        mobileView === "vertical"
          ? "max-md:min-h-0 max-md:w-full"
          : "max-md:w-[min(70vw,256px)] max-md:shrink-0 max-md:snap-start",
        isOver && "bg-blue-50/70 ring-2 ring-[#1D4ED8]/25 ring-inset"
      )}
    >
      <div
        className={cn(
          "stage-heading flex min-w-0 items-center gap-2 border-b-2 px-2 pb-2 max-md:gap-1.5 max-md:px-1.5",
          theme.border
        )}
      >
        <span className={cn("h-2 w-2 shrink-0 rounded-full", theme.dot)} />
        <span className="whitespace-nowrap text-sm font-bold tracking-[0.025em] text-[#111827] max-md:text-[13px]">
          {STATUS_LABELS[status]}
        </span>
        <span
          className={cn(
            "flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-bold",
            theme.countBg
          )}
        >
          {applications.length}
        </span>
        {(status === "campus_drive" || status === "needs_review") && (
          <details className="stage-info">
            <summary aria-label={"About " + STATUS_LABELS[status]}><HelpCircle size={16}/></summary>
            <p>{status === "campus_drive"
              ? "Placement-cell announcements. Move a card to Applied after you register."
              : "AI was unsure. Move each card to the right stage."}</p>
          </details>
        )}
      </div>

      {showLeftoverStudentNote && (
        <p className="px-2 text-[11px] leading-snug text-[#6B7280] max-md:px-1.5">
          Student mode is off. Move or delete these cards to hide this column.
        </p>
      )}

      {applications.length === 0 ? (
        <div
          className={cn(
            "flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[#E5E7EB] p-4 text-center",
            mobileView === "vertical" && "max-md:min-h-[72px] max-md:flex-none max-md:py-4"
          )}
        >
          <span className="text-xs text-[#9CA3AF]">
            {isOver
              ? "Drop card here"
              : status === "campus_drive"
                ? "No campus drives"
                : "No applications"}
          </span>
        </div>
      ) : (
        applications.map((app) => (
          <KanbanCard
            key={app.id}
            application={app}
            isMoveOpen={moveTargetId === app.id}
            onOpenMoveMenu={
              onOpenMoveMenu ? () => onOpenMoveMenu(app.id) : undefined
            }
            onManualMove={onManualMove}
            onDelete={onDelete}
            onEditStageDate={onEditStageDate}
          />
        ))
      )}
    </div>
  );
}
