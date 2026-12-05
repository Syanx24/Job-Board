import type { ApplicationStatus } from "@/lib/status";

export interface BoardColumnStyle {
  border: string;
  dot: string;
  countBg: string;
  cardBorder: string;
}

export const BOARD_COLUMN_STYLES: Record<ApplicationStatus, BoardColumnStyle> = {
  campus_drive: {
    border: "border-teal-500/60",
    dot: "bg-teal-600",
    countBg: "bg-teal-100 text-teal-800",
    cardBorder: "border-[#EFECE3]",
  },
  applied: {
    border: "border-[#1D4ED8]/40",
    dot: "bg-[#1D4ED8]",
    countBg: "bg-blue-100 text-[#1D4ED8]",
    cardBorder: "border-[#EFECE3]",
  },
  assessment: {
    border: "border-violet-500/50",
    dot: "bg-violet-600",
    countBg: "bg-violet-100 text-violet-700",
    cardBorder: "border-[#EFECE3]",
  },
  interview: {
    border: "border-[#F59E0B]",
    dot: "bg-[#F59E0B]",
    countBg: "bg-amber-100 text-amber-800",
    cardBorder: "border-amber-200/80",
  },
  offer: {
    border: "border-[#059669]",
    dot: "bg-[#059669]",
    countBg: "bg-emerald-100 text-[#059669]",
    cardBorder: "border-emerald-200 bg-emerald-50/50",
  },
  rejected: {
    border: "border-rose-500/60",
    dot: "bg-rose-500",
    countBg: "bg-rose-100 text-rose-700",
    cardBorder: "border-rose-100",
  },
  needs_review: {
    border: "border-amber-400",
    dot: "bg-[#F59E0B]",
    countBg: "bg-amber-100 text-amber-900",
    cardBorder: "border-2 border-amber-300/80",
  },
};
