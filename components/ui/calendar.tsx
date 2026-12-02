"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAY_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function getLocaleFirstDayOfWeek(): number {
  if (typeof navigator === "undefined") return 0;
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & {
      weekInfo?: { firstDay?: number };
      getWeekInfo?: () => { firstDay?: number };
    };
    const info = locale.getWeekInfo?.() ?? locale.weekInfo;
    if (info?.firstDay) {
      // Intl weekInfo uses 1=Mon..7=Sun
      return info.firstDay % 7;
    }
  } catch {
    // Fallback to Sunday
  }
  return 0;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function buildMonthGrid(year: number, month: number, firstDayOfWeek: number) {
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() - firstDayOfWeek + 7) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    cells.push(
      new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      )
    );
  }
  return cells;
}

export interface CalendarProps {
  selected: Date | null;
  onSelect: (date: Date) => void;
  className?: string;
}

export function Calendar({ selected, onSelect, className }: CalendarProps) {
  const today = React.useMemo(() => new Date(), []);
  const initialRefDate = selected ?? today;

  const [viewYear, setViewYear] = React.useState(initialRefDate.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(initialRefDate.getMonth());
  const [focusedDate, setFocusedDate] = React.useState<Date>(
    selected ?? today
  );
  const firstDayOfWeek = React.useMemo(() => getLocaleFirstDayOfWeek(), []);
  const gridRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const targetBtn = gridRef.current?.querySelector<HTMLButtonElement>(
      `[data-date="${focusedDate.getFullYear()}-${focusedDate.getMonth()}-${focusedDate.getDate()}"]`
    );
    targetBtn?.focus();
  }, [focusedDate, viewMonth, viewYear]);

  const cells = React.useMemo(
    () => buildMonthGrid(viewYear, viewMonth, firstDayOfWeek),
    [viewYear, viewMonth, firstDayOfWeek]
  );

  const orderedWeekdays = React.useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const idx = (firstDayOfWeek + i) % 7;
      return WEEKDAY_SHORT[idx];
    });
  }, [firstDayOfWeek]);

  const yearOptions = React.useMemo(() => {
    const base = today.getFullYear();
    const list: number[] = [];
    for (let y = base - 10; y <= base + 10; y++) {
      list.push(y);
    }
    return list;
  }, [today]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setFocusedDate(
      new Date(
        next.getFullYear(),
        next.getMonth(),
        Math.min(
          focusedDate.getDate(),
          new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
        )
      )
    );
  };

  const handleDayKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    day: Date
  ) => {
    let deltaDays = 0;
    if (event.key === "ArrowLeft") deltaDays = -1;
    else if (event.key === "ArrowRight") deltaDays = 1;
    else if (event.key === "ArrowUp") deltaDays = -7;
    else if (event.key === "ArrowDown") deltaDays = 7;
    else if (event.key === "PageUp") {
      event.preventDefault();
      shiftMonth(-1);
      return;
    } else if (event.key === "PageDown") {
      event.preventDefault();
      shiftMonth(1);
      return;
    } else {
      return;
    }

    event.preventDefault();
    const next = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate() + deltaDays
    );
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setFocusedDate(next);
  };

  return (
    <div className={cn("w-[280px] select-none", className)}>
      {/* Month + Year Header */}
      <div className="mb-2.5 flex items-center justify-between gap-1.5">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => shiftMonth(-1)}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#FAF7F0] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1">
          <select
            aria-label="Select month"
            value={viewMonth}
            onChange={(e) => {
              const nextMonth = Number(e.target.value);
              setViewMonth(nextMonth);
              setFocusedDate(new Date(viewYear, nextMonth, 1));
            }}
            className="cursor-pointer rounded-lg border border-[#EFECE3] bg-white px-2 py-1 text-xs font-semibold text-[#111827] hover:bg-[#FAF7F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={viewYear}
            onChange={(e) => {
              const nextYear = Number(e.target.value);
              setViewYear(nextYear);
              setFocusedDate(new Date(nextYear, viewMonth, 1));
            }}
            className="cursor-pointer rounded-lg border border-[#EFECE3] bg-white px-2 py-1 text-xs font-semibold text-[#111827] hover:bg-[#FAF7F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => shiftMonth(1)}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#FAF7F0] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
        >
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="mb-1 grid grid-cols-7 text-center">
        {orderedWeekdays.map((wd) => (
          <span
            key={wd}
            className="py-1 text-[11px] font-medium text-[#6B7280]"
          >
            {wd}
          </span>
        ))}
      </div>

      {/* Day cells */}
      <div
        ref={gridRef}
        role="grid"
        aria-label={`${MONTH_NAMES[viewMonth]} ${viewYear}`}
        className="grid grid-cols-7 gap-y-0.5 text-center"
      >
        {cells.map((day) => {
          const isCurrentMonth = day.getMonth() === viewMonth;
          const isSelected = selected !== null && isSameCalendarDay(day, selected);
          const isToday = isSameCalendarDay(day, today);
          const isFocused = isSameCalendarDay(day, focusedDate);

          return (
            <div
              key={day.toISOString()}
              role="gridcell"
              aria-selected={isSelected}
              className="flex justify-center"
            >
              <button
                type="button"
                data-date={`${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`}
                tabIndex={isFocused ? 0 : -1}
                aria-pressed={isSelected}
                aria-label={day.toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
                onClick={() => onSelect(day)}
                onKeyDown={(e) => handleDayKeyDown(e, day)}
                className={cn(
                  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1",
                  isSelected
                    ? "bg-[#111827] font-semibold text-white hover:bg-[#1F2937]"
                    : isCurrentMonth
                      ? "font-medium text-[#111827] hover:bg-[#FAF7F0]"
                      : "font-normal text-[#6B7280] hover:bg-[#FAF7F0]",
                  !isSelected &&
                    isToday &&
                    "ring-1 ring-[#1D4ED8]/60 font-semibold"
                )}
              >
                {day.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
