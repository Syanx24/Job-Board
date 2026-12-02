"use client";

import { cn } from "@/lib/utils";

export type CtaChipStatus = "applied" | "interview" | "offer";

interface StatusChipStyle {
  label: string;
  pill: string;
  dot: string;
  glow: string;
}

export const STATUS_CHIP_STYLES: Record<CtaChipStatus, StatusChipStyle> = {
  applied: {
    label: "Applied",
    pill: "border-blue-200 bg-blue-50 text-[#1D4ED8]",
    dot: "bg-[#1D4ED8]",
    glow: "bg-blue-400/35",
  },
  interview: {
    label: "Interview",
    pill: "border-amber-200 bg-amber-50 text-amber-900",
    dot: "bg-[#F59E0B]",
    glow: "bg-amber-400/35",
  },
  offer: {
    label: "Offer",
    pill: "border-[#059669]/20 bg-[#D1FAE5] text-[#059669]",
    dot: "bg-[#059669]",
    glow: "bg-emerald-400/35",
  },
};

interface StatusChipProps {
  status: CtaChipStatus;
  className?: string;
}

export function StatusChip({ status, className }: StatusChipProps) {
  const token = STATUS_CHIP_STYLES[status];

  return (
    <span
      className={cn(
        "relative inline-flex h-5 items-center gap-1 rounded-full border px-2 font-mono text-[9px] font-bold tracking-wider whitespace-nowrap uppercase shadow-xs min-[400px]:h-6 min-[400px]:gap-1.5 min-[400px]:px-2.5 min-[400px]:text-[11px]",
        token.pill,
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          token.dot
        )}
      />
      <span>{token.label}</span>
    </span>
  );
}
