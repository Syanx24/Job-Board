"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

interface ToggleGroupContextValue {
  value: string;
  onValueChange: (value: string) => void;
  indicatorId: string;
}

const ToggleGroupContext = React.createContext<ToggleGroupContextValue | null>(
  null
);

function useToggleGroupContext(): ToggleGroupContextValue {
  const ctx = React.useContext(ToggleGroupContext);
  if (!ctx) {
    throw new Error(
      "ToggleGroupItem must be used within a <ToggleGroup>."
    );
  }
  return ctx;
}

export interface ToggleGroupProps
  extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  onValueChange: (value: string) => void;
}

export function ToggleGroup({
  value,
  onValueChange,
  className,
  children,
  ...props
}: ToggleGroupProps) {
  const indicatorId = React.useId();
  const ctx = React.useMemo<ToggleGroupContextValue>(
    () => ({ value, onValueChange, indicatorId }),
    [value, onValueChange, indicatorId]
  );

  return (
    <ToggleGroupContext.Provider value={ctx}>
      <div
        role="group"
        className={cn(
          "relative inline-flex items-center rounded-full border border-[#EFECE3] bg-[#FAF7F0] p-1",
          className
        )}
        {...props}
      >
        {children}
      </div>
    </ToggleGroupContext.Provider>
  );
}

export interface ToggleGroupItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "value"> {
  value: string;
  indicatorClassName?: string;
}

export function ToggleGroupItem({
  value,
  indicatorClassName,
  className,
  children,
  onClick,
  disabled,
  ...props
}: ToggleGroupItemProps) {
  const { value: activeValue, onValueChange, indicatorId } =
    useToggleGroupContext();
  const prefersReducedMotion = useReducedMotion();
  const isSelected = activeValue === value;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={isSelected}
      data-state={isSelected ? "on" : "off"}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && !isSelected) {
          onValueChange(value);
        }
      }}
      className={cn(
        "relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-xs transition-[color,transform] duration-200 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
        isSelected
          ? "font-semibold text-white"
          : "font-medium text-[#4B5563] hover:text-[#111827]",
        className
      )}
      {...props}
    >
      {isSelected && (
        <motion.span
          layoutId={indicatorId}
          aria-hidden="true"
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }
          }
          className={cn(
            "absolute inset-0 rounded-full bg-[#111827] shadow-xs",
            indicatorClassName
          )}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {children}
      </span>
    </button>
  );
}
