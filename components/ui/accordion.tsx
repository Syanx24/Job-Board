"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface AccordionContextValue {
  openValue: string;
  toggleValue: (value: string) => void;
  registerTrigger: (value: string, el: HTMLButtonElement | null) => void;
  focusRelativeTrigger: (currentValue: string, direction: "next" | "prev" | "first" | "last") => void;
}

const AccordionContext = React.createContext<AccordionContextValue | null>(null);

function useAccordionContext(): AccordionContextValue {
  const ctx = React.useContext(AccordionContext);
  if (!ctx) {
    throw new Error("Accordion components must be used within <Accordion>.");
  }
  return ctx;
}

interface AccordionItemContextValue {
  value: string;
  isOpen: boolean;
  triggerId: string;
  contentId: string;
}

const AccordionItemContext =
  React.createContext<AccordionItemContextValue | null>(null);

function useAccordionItemContext(): AccordionItemContextValue {
  const ctx = React.useContext(AccordionItemContext);
  if (!ctx) {
    throw new Error(
      "AccordionTrigger and AccordionContent must be used within <AccordionItem>."
    );
  }
  return ctx;
}

export interface AccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  type?: "single";
  collapsible?: boolean;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
}

export function Accordion({
  collapsible = true,
  defaultValue = "",
  value,
  onValueChange,
  className,
  children,
  ...props
}: AccordionProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  const openValue = value !== undefined ? value : internalValue;
  const triggerMapRef = React.useRef<Map<string, HTMLButtonElement>>(new Map());

  const toggleValue = React.useCallback(
    (itemValue: string) => {
      const isCurrentlyOpen = openValue === itemValue;
      if (isCurrentlyOpen && !collapsible) {
        return;
      }
      const next = isCurrentlyOpen ? "" : itemValue;
      if (value === undefined) {
        setInternalValue(next);
      }
      onValueChange?.(next);
    },
    [collapsible, onValueChange, openValue, value]
  );

  const registerTrigger = React.useCallback(
    (itemValue: string, el: HTMLButtonElement | null) => {
      if (el) {
        triggerMapRef.current.set(itemValue, el);
      } else {
        triggerMapRef.current.delete(itemValue);
      }
    },
    []
  );

  const focusRelativeTrigger = React.useCallback(
    (currentValue: string, direction: "next" | "prev" | "first" | "last") => {
      const entries = Array.from(triggerMapRef.current.entries());
      if (entries.length === 0) return;

      let targetIndex = 0;
      if (direction === "first") {
        targetIndex = 0;
      } else if (direction === "last") {
        targetIndex = entries.length - 1;
      } else {
        const currentIndex = entries.findIndex(([v]) => v === currentValue);
        if (currentIndex === -1) return;
        targetIndex =
          direction === "next"
            ? (currentIndex + 1) % entries.length
            : (currentIndex - 1 + entries.length) % entries.length;
      }

      entries[targetIndex]?.[1].focus();
    },
    []
  );

  const ctx = React.useMemo<AccordionContextValue>(
    () => ({
      openValue,
      toggleValue,
      registerTrigger,
      focusRelativeTrigger,
    }),
    [openValue, toggleValue, registerTrigger, focusRelativeTrigger]
  );

  return (
    <AccordionContext.Provider value={ctx}>
      <div className={cn("w-full", className)} {...props}>
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

export interface AccordionItemProps
  extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function AccordionItem({
  value,
  className,
  children,
  ...props
}: AccordionItemProps) {
  const { openValue } = useAccordionContext();
  const baseId = React.useId();
  const isOpen = openValue === value;

  const itemCtx = React.useMemo<AccordionItemContextValue>(
    () => ({
      value,
      isOpen,
      triggerId: `${baseId}-trigger`,
      contentId: `${baseId}-content`,
    }),
    [baseId, isOpen, value]
  );

  return (
    <AccordionItemContext.Provider value={itemCtx}>
      <div
        data-state={isOpen ? "open" : "closed"}
        className={cn("border-b border-[#EFECE3]", className)}
        {...props}
      >
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
}

export interface AccordionTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  headingLevel?: "h2" | "h3" | "h4";
}

export function AccordionTrigger({
  headingLevel = "h3",
  className,
  children,
  onKeyDown,
  ...props
}: AccordionTriggerProps) {
  const { toggleValue, registerTrigger, focusRelativeTrigger } =
    useAccordionContext();
  const { value, isOpen, triggerId, contentId } = useAccordionItemContext();
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    registerTrigger(value, buttonRef.current);
    return () => registerTrigger(value, null);
  }, [registerTrigger, value]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusRelativeTrigger(value, "next");
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusRelativeTrigger(value, "prev");
    } else if (event.key === "Home") {
      event.preventDefault();
      focusRelativeTrigger(value, "first");
    } else if (event.key === "End") {
      event.preventDefault();
      focusRelativeTrigger(value, "last");
    }
  };

  const Heading = headingLevel;

  return (
    <Heading className="flex w-full">
      <button
        ref={buttonRef}
        id={triggerId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={contentId}
        data-state={isOpen ? "open" : "closed"}
        onClick={() => toggleValue(value)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 py-4 text-left transition-colors duration-150 focus-visible:outline-none",
          className
        )}
        {...props}
      >
        {children}
      </button>
    </Heading>
  );
}

export type AccordionContentProps = React.HTMLAttributes<HTMLDivElement>;

export function AccordionContent({
  className,
  children,
  ...props
}: AccordionContentProps) {
  const { isOpen, triggerId, contentId } = useAccordionItemContext();

  return (
    <div
      id={contentId}
      role="region"
      aria-labelledby={triggerId}
      aria-hidden={!isOpen}
      inert={!isOpen ? true : undefined}
      data-state={isOpen ? "open" : "closed"}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
        isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}
      {...props}
    >
      <div className="overflow-hidden">
        <div className={cn("pb-4", className)}>{children}</div>
      </div>
    </div>
  );
}
