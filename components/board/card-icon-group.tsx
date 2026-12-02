"use client";

import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { GripVertical, Mail, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface CardIconGroupProps {
  gmailHref: string;
  onRequestDelete?: () => void;
  dragAttributes?: DraggableAttributes;
  dragListeners?: DraggableSyntheticListeners;
  isOverlay?: boolean;
}

const ICON_BUTTON_BASE =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#D1D5DB] transition-colors group-hover:text-[#9CA3AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1";

export function CardIconGroup({
  gmailHref,
  onRequestDelete,
  dragAttributes,
  dragListeners,
  isOverlay = false,
}: CardIconGroupProps) {
  return (
    <div className="flex w-[76px] shrink-0 items-center justify-end">
      <a
        href={gmailHref}
        target="_blank"
        rel="noopener noreferrer"
        title="Open email"
        aria-label="Open email"
        className={cn(
          ICON_BUTTON_BASE,
          "hover:bg-[#F3F4F6] hover:!text-[#4B5563]"
        )}
      >
        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
      </a>

      <button
        type="button"
        title="Delete card"
        aria-label="Delete card"
        disabled={isOverlay || !onRequestDelete}
        onClick={onRequestDelete}
        className={cn(
          ICON_BUTTON_BASE,
          "ml-1 hover:bg-rose-50 hover:!text-rose-600 disabled:pointer-events-none"
        )}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        title="Drag to move"
        aria-label="Drag to move"
        className={cn(
          ICON_BUTTON_BASE,
          "cursor-grab hover:bg-[#F3F4F6] hover:!text-[#4B5563] active:cursor-grabbing"
        )}
        {...(isOverlay ? {} : dragAttributes)}
        {...(isOverlay ? {} : dragListeners)}
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
