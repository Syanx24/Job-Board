"use client";

import * as React from "react";
import { Check, Clock } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const PLACEHOLDER = "Select time (optional)";
const NO_TIME_LABEL = "No time";
const DONE_LABEL = "Done";

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;
const PERIODS = ["AM", "PM"] as const;
type Period = (typeof PERIODS)[number];

function parse24HourTime(
  value: string
): { hour12: number; minute: number; period: Period } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!m) return null;
  const h24 = Number(m[1]);
  const minute = Number(m[2]);
  const period: Period = h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

function to24HourString(hour12: number, minute: number, period: Period): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function format12HourDisplay(value: string): string | null {
  const parsed = parse24HourTime(value);
  if (!parsed) return null;
  return `${parsed.hour12}:${String(parsed.minute).padStart(2, "0")} ${parsed.period}`;
}

interface StageTimePickerProps {
  id: string;
  value: string;
  onChange: (nextTime: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  avoidOverlapRef?: React.RefObject<HTMLElement | null>;
}

export function StageTimePicker({
  id,
  value,
  onChange,
  open,
  onOpenChange,
  disabled = false,
  avoidOverlapRef,
}: StageTimePickerProps) {
  const parsed = React.useMemo(() => parse24HourTime(value), [value]);
  const displayLabel = format12HourDisplay(value);
  const lastPeriodRef = React.useRef<Period>("AM");
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const noTimeRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (parsed) {
      lastPeriodRef.current = parsed.period;
    }
  }, [parsed]);

  React.useEffect(() => {
    if (!open) return;

    const frame = requestAnimationFrame(() => {
      const selectedButtons =
        panelRef.current?.querySelectorAll<HTMLElement>(
          '[aria-selected="true"]'
        ) ?? [];
      for (const el of selectedButtons) {
        el.scrollIntoView({ block: "nearest" });
      }
      const firstTarget = selectedButtons[0] ?? noTimeRef.current;
      firstTarget?.focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [open]);

  const selectHour = (hour12: number) => {
    const minute = parsed ? parsed.minute : 0;
    const period = parsed ? parsed.period : lastPeriodRef.current;
    onChange(to24HourString(hour12, minute, period));
  };

  const selectMinute = (minute: number) => {
    const hour12 = parsed ? parsed.hour12 : 12;
    const period = parsed ? parsed.period : lastPeriodRef.current;
    onChange(to24HourString(hour12, minute, period));
  };

  const selectPeriod = (period: Period) => {
    lastPeriodRef.current = period;
    const hour12 = parsed ? parsed.hour12 : 12;
    const minute = parsed ? parsed.minute : 0;
    onChange(to24HourString(hour12, minute, period));
  };

  const handleColumnKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    onStep: (direction: -1 | 1) => void
  ) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      onStep(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      onStep(-1);
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        id={id}
        aria-haspopup="dialog"
        disabled={disabled}
        className={cn(
          "flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 text-left text-sm shadow-2xs transition-colors hover:bg-[#FAF7F0]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50",
          displayLabel ? "text-[#111827]" : "text-[#4B5563]"
        )}
      >
        <span className="truncate">{displayLabel ?? PLACEHOLDER}</span>
        <Clock
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[#6B7280]"
        />
      </PopoverTrigger>

      <PopoverContent align="end" avoidOverlapRef={avoidOverlapRef}>
        <div ref={panelRef} className="w-[244px] space-y-2.5">
          {/* No time option */}
          <button
            ref={noTimeRef}
            type="button"
            onClick={() => onChange("")}
            className={cn(
              "flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
              !parsed
                ? "bg-[#FAF7F0] font-semibold text-[#111827]"
                : "text-[#4B5563] hover:bg-[#FAF7F0]"
            )}
          >
            <span>{NO_TIME_LABEL}</span>
            {!parsed && (
              <Check
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#1D4ED8]"
              />
            )}
          </button>

          {/* 3 scrollable columns: Hour | Minute | AM/PM */}
          <div className="grid grid-cols-3 gap-1.5 border-y border-[#EFECE3] py-2">
            {/* Hour column */}
            <div
              role="listbox"
              aria-label="Hour"
              className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5"
              onKeyDown={(e) =>
                handleColumnKeyDown(e, (dir) => {
                  const curIdx = parsed
                    ? HOURS.indexOf(parsed.hour12 as (typeof HOURS)[number])
                    : -1;
                  const nextIdx =
                    curIdx === -1
                      ? 0
                      : (curIdx + dir + HOURS.length) % HOURS.length;
                  selectHour(HOURS[nextIdx]);
                })
              }
            >
              {HOURS.map((h) => {
                const isSelected = parsed?.hour12 === h;
                return (
                  <button
                    key={h}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectHour(h)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
                      isSelected
                        ? "bg-[#FAF7F0] font-semibold text-[#111827]"
                        : "text-[#374151] hover:bg-[#FAF7F0]"
                    )}
                  >
                    <span>{h}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-3 w-3 text-[#1D4ED8]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Minute column */}
            <div
              role="listbox"
              aria-label="Minute"
              className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5"
              onKeyDown={(e) =>
                handleColumnKeyDown(e, (dir) => {
                  const curIdx = parsed
                    ? MINUTES.indexOf(
                        parsed.minute as (typeof MINUTES)[number]
                      )
                    : -1;
                  const nextIdx =
                    curIdx === -1
                      ? 0
                      : (curIdx + dir + MINUTES.length) % MINUTES.length;
                  selectMinute(MINUTES[nextIdx]);
                })
              }
            >
              {MINUTES.map((m) => {
                const isSelected = parsed?.minute === m;
                return (
                  <button
                    key={m}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectMinute(m)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
                      isSelected
                        ? "bg-[#FAF7F0] font-semibold text-[#111827]"
                        : "text-[#374151] hover:bg-[#FAF7F0]"
                    )}
                  >
                    <span>{String(m).padStart(2, "0")}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-3 w-3 text-[#1D4ED8]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* AM/PM column */}
            <div
              role="listbox"
              aria-label="Period"
              className="max-h-40 space-y-0.5 overflow-y-auto"
              onKeyDown={(e) =>
                handleColumnKeyDown(e, (dir) => {
                  const curIdx = parsed ? PERIODS.indexOf(parsed.period) : -1;
                  const nextIdx =
                    curIdx === -1
                      ? 0
                      : (curIdx + dir + PERIODS.length) % PERIODS.length;
                  selectPeriod(PERIODS[nextIdx]);
                })
              }
            >
              {PERIODS.map((p) => {
                const isSelected = parsed?.period === p;
                return (
                  <button
                    key={p}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectPeriod(p)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
                      isSelected
                        ? "bg-[#FAF7F0] font-semibold text-[#111827]"
                        : "text-[#374151] hover:bg-[#FAF7F0]"
                    )}
                  >
                    <span>{p}</span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-3 w-3 text-[#1D4ED8]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-8 cursor-pointer items-center justify-center rounded-full bg-[#111827] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              {DONE_LABEL}
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
