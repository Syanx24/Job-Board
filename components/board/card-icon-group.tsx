"use client";

import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { ArrowRightLeft, GripVertical, Mail, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface CardIconGroupProps {
  gmailHref: string;
  onRequestDelete?: () => void;
  isMoveOpen?: boolean;
  onOpenMoveMenu?: () => void;
  dragAttributes?: DraggableAttributes;
  dragListeners?: DraggableSyntheticListeners;
  isOverlay?: boolean;
}

const ICON_BUTTON_BASE =
  "card-action inline-flex shrink-0 items-center justify-center rounded-lg text-[#575a65] transition-colors focus-visible:ring-2 focus-visible:ring-[#002fa7]";

export function CardIconGroup({
  gmailHref,
  onRequestDelete,
  isMoveOpen = false,
  onOpenMoveMenu,
  dragAttributes,
  dragListeners,
  isOverlay = false,
}: CardIconGroupProps) {
  return (
    <div className="flex shrink-0 items-center justify-end gap-0.5 max-md:gap-0">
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
          "cursor-pointer hover:bg-rose-50 hover:!text-rose-600 disabled:pointer-events-none"
        )}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        title="Move to another stage"
        aria-label="Move to another stage"
        aria-haspopup="dialog"
        aria-expanded={isMoveOpen}
        disabled={isOverlay || !onOpenMoveMenu}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={onOpenMoveMenu}
        className={cn(
          ICON_BUTTON_BASE,
          "cursor-pointer hover:bg-[#F3F4F6] hover:!text-[#4B5563] disabled:pointer-events-none"
        )}
      >
        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        title="Drag to move"
        aria-label="Drag to move"
        className={cn(
          ICON_BUTTON_BASE,
          "cursor-grab hover:bg-[#F3F4F6] hover:!text-[#4B5563] active:cursor-grabbing max-md:touch-none max-md:after:-inset-y-2 max-md:after:-right-1.5 max-md:after:-left-0.5"
        )}
        {...(isOverlay ? {} : dragAttributes)}
        {...(isOverlay ? {} : dragListeners)}
      >
        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
