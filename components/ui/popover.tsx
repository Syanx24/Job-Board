"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface PopoverContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}

const PopoverContext = React.createContext<PopoverContextValue | null>(null);

function usePopoverContext(): PopoverContextValue {
  const ctx = React.useContext(PopoverContext);
  if (!ctx) {
    throw new Error(
      "PopoverTrigger and PopoverContent must be used within <Popover>."
    );
  }
  return ctx;
}

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

export function Popover({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
}: PopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange]
  );

  const ctx = React.useMemo<PopoverContextValue>(
    () => ({ open, onOpenChange: handleOpenChange, triggerRef }),
    [open, handleOpenChange]
  );

  return (
    <PopoverContext.Provider value={ctx}>{children}</PopoverContext.Provider>
  );
}

export type PopoverTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export const PopoverTrigger = React.forwardRef<
  HTMLButtonElement,
  PopoverTriggerProps
>(({ type = "button", onClick, ...props }, forwardedRef) => {
  const { open, onOpenChange, triggerRef } = usePopoverContext();

  const setRefs = React.useCallback(
    (node: HTMLButtonElement | null) => {
      triggerRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef, triggerRef]
  );

  return (
    <button
      ref={setRefs}
      type={type}
      aria-expanded={open}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) {
          onOpenChange(!open);
        }
      }}
      {...props}
    />
  );
});
PopoverTrigger.displayName = "PopoverTrigger";

export interface PopoverContentProps
  extends React.HTMLAttributes<HTMLDivElement> {
  align?: "start" | "end";
  avoidOverlapRef?: React.RefObject<HTMLElement | null>;
}

export function PopoverContent({
  align = "start",
  avoidOverlapRef,
  className,
  children,
  ...props
}: PopoverContentProps) {
  const { open, onOpenChange, triggerRef } = usePopoverContext();
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const wasOpenRef = React.useRef(false);
  const [coords, setCoords] = React.useState<{
    top: number;
    left: number;
    placement: "bottom" | "top";
  } | null>(null);

  const updatePosition = React.useCallback(() => {
    const triggerEl = triggerRef.current;
    const contentEl = contentRef.current;
    if (!triggerEl || !contentEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const contentRect = contentEl.getBoundingClientRect();
    const avoidRect = avoidOverlapRef?.current?.getBoundingClientRect() ?? null;
    const gap = 6;
    const margin = 12;

    const belowTop = triggerRect.bottom + gap;
    const belowBottom = belowTop + contentRect.height;
    const aboveTop = triggerRect.top - gap - contentRect.height;

    const overlapsAvoid =
      avoidRect !== null &&
      belowBottom > avoidRect.top - 4 &&
      belowTop < avoidRect.bottom;
    const overflowsBottom = belowBottom > window.innerHeight - margin;
    const fitsAbove = aboveTop >= margin;

    const placement: "bottom" | "top" =
      (overlapsAvoid || overflowsBottom) && fitsAbove ? "top" : "bottom";

    const top =
      placement === "top"
        ? Math.max(margin, aboveTop)
        : Math.min(belowTop, window.innerHeight - contentRect.height - margin);

    const rawLeft =
      align === "end"
        ? triggerRect.right - contentRect.width
        : triggerRect.left;
    const left = Math.max(
      margin,
      Math.min(rawLeft, window.innerWidth - contentRect.width - margin)
    );

    setCoords({ top, left, placement });
  }, [align, avoidOverlapRef, triggerRef]);

  React.useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        triggerRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        contentRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      onOpenChange(false);
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("mousedown", handlePointerDown, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("mousedown", handlePointerDown, true);
    };
  }, [open, onOpenChange, triggerRef, updatePosition]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const activeCoords = open ? coords : null;

  return createPortal(
    <div
      ref={contentRef}
      data-popover-content="true"
      data-placement={activeCoords?.placement ?? "bottom"}
      style={
        activeCoords
          ? { top: activeCoords.top, left: activeCoords.left }
          : { top: -9999, left: -9999 }
      }
      className={cn(
        "fixed z-[60] rounded-2xl border border-[#EFECE3] bg-white p-3 shadow-[0_14px_32px_-8px_rgba(17,24,39,0.16)] transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none",
        activeCoords ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
        className
      )}
      {...props}
    >
      {children}
    </div>,
    document.body
  );
}
