"use client";

import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { CardIconGroup } from "./card-icon-group";

interface CardBottomRowProps {
  updatedText: string;
  gmailHref: string;
  onRequestDelete?: () => void;
  isMoveOpen?: boolean;
  onOpenMoveMenu?: () => void;
  dragAttributes?: DraggableAttributes;
  dragListeners?: DraggableSyntheticListeners;
  isOverlay?: boolean;
}

export function CardBottomRow({
  updatedText,
  gmailHref,
  onRequestDelete,
  isMoveOpen = false,
  onOpenMoveMenu,
  dragAttributes,
  dragListeners,
  isOverlay = false,
}: CardBottomRowProps) {
  return (
    <div className="card-tools flex min-w-0 items-center justify-between gap-1 pt-0.5">
      <span
        suppressHydrationWarning
        className="min-w-0 truncate text-[10.5px] leading-none text-[#9CA3AF] whitespace-nowrap"
      >
        Updated {updatedText}
      </span>

      <CardIconGroup
        gmailHref={gmailHref}
        onRequestDelete={onRequestDelete}
        isMoveOpen={isMoveOpen}
        onOpenMoveMenu={onOpenMoveMenu}
        dragAttributes={dragAttributes}
        dragListeners={dragListeners}
        isOverlay={isOverlay}
      />
    </div>
  );
}
