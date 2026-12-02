"use client";

import * as React from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const PLACEHOLDER = "Select date";

function parseIsoDateLocal(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDisplayDate(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface StageDatePickerProps {
  id: string;
  value: string;
  onChange: (nextDate: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  avoidOverlapRef?: React.RefObject<HTMLElement | null>;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}

export function StageDatePicker({
  id,
  value,
  onChange,
  open,
  onOpenChange,
  disabled = false,
  avoidOverlapRef,
  triggerRef,
}: StageDatePickerProps) {
  const selectedDate = React.useMemo(() => parseIsoDateLocal(value), [value]);
  const displayLabel = formatDisplayDate(value);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        ref={triggerRef}
        id={id}
        aria-haspopup="dialog"
        disabled={disabled}
        className={cn(
          "flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 text-left text-sm shadow-2xs transition-colors hover:bg-[#FAF7F0]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50",
          displayLabel ? "text-[#111827]" : "text-[#4B5563]"
        )}
      >
        <span className="truncate">{displayLabel ?? PLACEHOLDER}</span>
        <CalendarIcon
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[#6B7280]"
        />
      </PopoverTrigger>

      <PopoverContent avoidOverlapRef={avoidOverlapRef}>
        <Calendar
          selected={selectedDate}
          onSelect={(date) => {
            onChange(toIsoDateString(date));
            onOpenChange(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
