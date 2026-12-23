"use client";

import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Calendar } from "lucide-react";
import type { ApplicationWithConfidence } from "@/lib/db/queries";
import { formatRelativeTime } from "@/lib/eventDate";
import {
  formatCampusDeadlineChip,
  formatStageDateChip,
  isDatedStage,
  type CampusDeadlineTone,
  type DatedStage,
} from "@/lib/stageEventDate";
import type { ApplicationStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { BOARD_COLUMN_STYLES } from "./board-theme";
import { CardBottomRow } from "./card-bottom-row";
import { DeleteCardDialog } from "./delete-card-dialog";

interface KanbanCardProps {
  application: ApplicationWithConfidence;
  onManualMove?: (applicationId: string, toStatus: ApplicationStatus) => void;
  onDelete?: (applicationId: string) => Promise<void>;
  onEditStageDate?: (applicationId: string, stage: DatedStage) => void;
  isMoveOpen?: boolean;
  onOpenMoveMenu?: () => void;
  isOverlay?: boolean;
}

const DATE_CHIP_STYLES: Partial<
  Record<ApplicationStatus, { pill: string; icon: string }>
> = {
  assessment: {
    pill: "border border-violet-200/80 bg-violet-50 text-violet-700",
    icon: "text-violet-600",
  },
  interview: {
    pill: "border border-amber-200/80 bg-amber-50 text-amber-900",
    icon: "text-amber-600",
  },
};

const CAMPUS_DEADLINE_STYLES: Record<
  CampusDeadlineTone,
  { pill: string; icon: string }
> = {
  today: {
    pill: "border border-rose-200/90 bg-rose-50 text-rose-700",
    icon: "text-rose-600",
  },
  soon: {
    pill: "border border-amber-200/80 bg-amber-50 text-amber-900",
    icon: "text-amber-600",
  },
  past: {
    pill: "border border-[#E5E7EB] bg-[#F3F4F6] text-[#6B7280]",
    icon: "text-[#9CA3AF]",
  },
  upcoming: {
    pill: "border border-teal-200/80 bg-teal-50 text-teal-800",
    icon: "text-teal-600",
  },
};

export function KanbanCard({
  application,
  onDelete,
  onEditStageDate,
  isMoveOpen = false,
  onOpenMoveMenu,
  isOverlay = false,
}: KanbanCardProps) {
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: application.id,
      data: { status: application.status },
      disabled: isOverlay || isDeleteOpen || isMoveOpen,
    });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const theme = BOARD_COLUMN_STYLES[application.status];
  const gmailHref = application.threadId
    ? `https://mail.google.com/mail/u/0/#inbox/${application.threadId}`
    : `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(application.company)}`;

  const trimmedRole = application.role?.trim() ?? "";
  const isMissingRole =
    trimmedRole === "" || trimmedRole.toLowerCase() === "unknown role";
  const displayRole = isMissingRole
    ? application.status === "campus_drive"
      ? "Role unknown"
      : "Unknown Role"
    : trimmedRole;

  const datedStage = isDatedStage(application.status) ? application.status : null;
  const stageDate = datedStage ? application.stageDates[datedStage] ?? null : null;
  const isCampusDrive = datedStage === "campus_drive";
  const campusDeadline = isCampusDrive
    ? formatCampusDeadlineChip(stageDate)
    : null;
  const formattedStageDate = !isCampusDrive
    ? formatStageDateChip(stageDate)
    : null;
  const dateChipStyle = isCampusDrive
    ? campusDeadline
      ? CAMPUS_DEADLINE_STYLES[campusDeadline.tone]
      : CAMPUS_DEADLINE_STYLES.upcoming
    : datedStage
      ? DATE_CHIP_STYLES[datedStage] ?? null
      : null;
  const stageLabel =
    application.status === "assessment" ? "Assessment" : "Interview";
  const emptyDateChipLabel = isCampusDrive
    ? "Deadline · Add date"
    : `${stageLabel} · Add date`;
  const filledDateChipText = isCampusDrive
    ? campusDeadline?.label ?? null
    : formattedStageDate
      ? `${stageLabel}: ${formattedStageDate}`
      : null;

  return (
    <>
      <div
        ref={isOverlay ? undefined : setNodeRef}
        style={style}
        className={cn(
          "application-card group box-border flex w-full min-w-0 flex-col gap-2 rounded-2xl border bg-white px-3.5 py-3 shadow-2xs transition-all max-md:px-3 max-md:py-2.5",
          theme.cardBorder,
          application.status === "needs_review" &&
            "max-md:border max-md:ring-1 max-md:ring-amber-300/80 max-md:ring-inset",
          isDragging && "border-dashed opacity-30",
          isOverlay &&
            "scale-[1.02] rotate-1 shadow-xl ring-2 ring-[#1D4ED8]/25 motion-reduce:scale-100 motion-reduce:rotate-0"
        )}
      >
        <div className="application-info min-w-0">
          <p
            className="line-clamp-2 text-sm font-semibold leading-snug text-[#111827] max-md:line-clamp-none max-md:truncate"
            title={application.company}
          >
            {application.company}
          </p>
          <p
            className={cn(
              "mt-0.5 truncate text-xs",
              isMissingRole ? "italic text-[#9CA3AF]" : "text-[#6B7280]"
            )}
            title={displayRole}
          >
            {displayRole}
          </p>
        </div>

        {datedStage && dateChipStyle && (
          <div className="min-w-0">
            {filledDateChipText ? (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onEditStageDate?.(application.id, datedStage)}
                className={cn(
                  "inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 max-md:h-5 max-md:text-[9.5px]",
                  dateChipStyle.pill
                )}
              >
                <Calendar
                  className={cn("h-2.5 w-2.5 shrink-0", dateChipStyle.icon)}
                  aria-hidden="true"
                />
                <span
                  suppressHydrationWarning
                  className="min-w-0 truncate md:whitespace-nowrap"
                >
                  {filledDateChipText}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onEditStageDate?.(application.id, datedStage)}
                className="inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-[#D1D5DB] bg-[#FDFBF7] px-1.5 py-0.5 text-[10px] font-medium text-[#4B5563] transition-colors hover:border-[#9CA3AF] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 max-md:h-5 max-md:text-[9.5px]"
              >
                <Calendar
                  className="h-2.5 w-2.5 shrink-0 text-[#6B7280]"
                  aria-hidden="true"
                />
                <span className="min-w-0 truncate md:whitespace-nowrap">
                  {emptyDateChipLabel}
                </span>
              </button>
            )}
          </div>
        )}

        <CardBottomRow
          updatedText={formatRelativeTime(application.updatedAt)}
          gmailHref={gmailHref}
          onRequestDelete={onDelete ? () => setIsDeleteOpen(true) : undefined}
          isMoveOpen={isMoveOpen}
          onOpenMoveMenu={onOpenMoveMenu}
          dragAttributes={attributes}
          dragListeners={listeners}
          isOverlay={isOverlay}
        />
      </div>

      {onDelete && !isOverlay && (
        <DeleteCardDialog
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          company={application.company}
          role={displayRole}
          onConfirmDelete={() => onDelete(application.id)}
        />
      )}
    </>
  );
}
