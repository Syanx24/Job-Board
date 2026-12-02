"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { Mail } from "lucide-react";
import {
  STATUS_CHIP_STYLES,
  StatusChip,
  type CtaChipStatus,
} from "@/components/landing/status-chip";
import { cn } from "@/lib/utils";

/** Order of chips left-to-right and the envelope delivery cycle order. */
const CHIP_ORDER: readonly CtaChipStatus[] = ["applied", "interview", "offer"];

/** Total duration (in seconds) of one full envelope delivery + pause loop. */
const LOOP_DURATION_S = 2.6;

/** Envelope slide-in horizontal start offset (px) and upward arc peak (px). */
const ENVELOPE_ENTER_OFFSET_X = -26;
const ENVELOPE_ARC_HEIGHT_PX = -18;

/** Fallback horizontal distances (px) before DOM measurement runs. */
const DEFAULT_CHIP_DISTANCES: Record<CtaChipStatus, number> = {
  applied: 58,
  interview: 146,
  offer: 232,
};

/** Independent vertical float settings (3–4px, unsynced speeds & phases). */
const CHIP_FLOAT_CONFIG: Record<
  CtaChipStatus,
  { distance: number; duration: number; delay: number }
> = {
  applied: { distance: 3.5, duration: 2.3, delay: 0 },
  interview: { distance: 4, duration: 2.8, delay: 0.45 },
  offer: { distance: 3, duration: 3.2, delay: 0.9 },
};

export function FooterCtaVisual() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const envelopeSlotRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef<Partial<Record<CtaChipStatus, HTMLDivElement | null>>>(
    {}
  );

  const isInView = useInView(containerRef, { amount: 0.25 });
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = isInView && !prefersReducedMotion;

  const [cycleIndex, setCycleIndex] = useState(0);
  const [targetDistances, setTargetDistances] = useState<
    Record<CtaChipStatus, number>
  >(DEFAULT_CHIP_DISTANCES);

  const activeStatus = CHIP_ORDER[cycleIndex % CHIP_ORDER.length];

  useEffect(() => {
    const measureDistances = () => {
      const slotEl = envelopeSlotRef.current;
      if (!slotEl) return;

      const slotRect = slotEl.getBoundingClientRect();
      const slotCenterX = slotRect.left + slotRect.width / 2;
      const next: Record<CtaChipStatus, number> = {
        ...DEFAULT_CHIP_DISTANCES,
      };

      for (const status of CHIP_ORDER) {
        const chipEl = chipRefs.current[status];
        if (!chipEl) continue;
        const chipRect = chipEl.getBoundingClientRect();
        const chipCenterX = chipRect.left + chipRect.width / 2;
        next[status] = Math.round(chipCenterX - slotCenterX);
      }

      setTargetDistances(next);
    };

    measureDistances();
    window.addEventListener("resize", measureDistances);
    return () => window.removeEventListener("resize", measureDistances);
  }, []);

  useEffect(() => {
    if (!shouldAnimate) return;

    const timer = setTimeout(() => {
      setCycleIndex((prev) => (prev + 1) % CHIP_ORDER.length);
    }, LOOP_DURATION_S * 1000);

    return () => clearTimeout(timer);
  }, [shouldAnimate, cycleIndex]);

  const targetX = targetDistances[activeStatus];

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="mb-4 flex h-[72px] w-full items-center justify-center select-none"
    >
      <div className="relative flex items-center justify-center gap-1.5 min-[400px]:gap-2.5 sm:gap-3">
        {/* Envelope anchor slot on the left */}
        <div
          ref={envelopeSlotRef}
          className="relative mr-0.5 flex h-7 w-7 shrink-0 items-center justify-center min-[400px]:mr-1 min-[400px]:h-9 min-[400px]:w-9"
        >
          {prefersReducedMotion ? (
            <div className="flex h-7 w-7 items-center justify-center rounded-full border border-blue-200/90 bg-white text-[#1D4ED8] shadow-sm ring-4 ring-blue-100/70 min-[400px]:h-9 min-[400px]:w-9">
              <Mail className="h-3.5 w-3.5 min-[400px]:h-4 min-[400px]:w-4" />
            </div>
          ) : (
            <motion.div
              key={`envelope-${cycleIndex}`}
              initial={{
                x: ENVELOPE_ENTER_OFFSET_X,
                y: 0,
                opacity: 0,
                scale: 0.92,
              }}
              animate={
                shouldAnimate
                  ? {
                      x: [
                        ENVELOPE_ENTER_OFFSET_X,
                        0,
                        targetX * 0.52,
                        targetX,
                        targetX,
                        ENVELOPE_ENTER_OFFSET_X,
                      ],
                      y: [0, 0, ENVELOPE_ARC_HEIGHT_PX, -2, 2, 0],
                      opacity: [0, 1, 1, 1, 0, 0],
                      scale: [0.92, 1, 1.04, 0.96, 0.82, 0.92],
                    }
                  : {
                      x: 0,
                      y: 0,
                      opacity: 1,
                      scale: 1,
                    }
              }
              transition={
                shouldAnimate
                  ? {
                      duration: LOOP_DURATION_S,
                      times: [0, 0.16, 0.36, 0.58, 0.72, 1],
                      ease: "easeInOut",
                    }
                  : { duration: 0.2 }
              }
              className="pointer-events-none relative z-20 flex h-7 w-7 items-center justify-center rounded-full border border-blue-200/90 bg-white text-[#1D4ED8] shadow-sm ring-4 ring-blue-100/70 min-[400px]:h-9 min-[400px]:w-9"
            >
              <Mail className="h-3.5 w-3.5 min-[400px]:h-4 min-[400px]:w-4" />
            </motion.div>
          )}
        </div>

        {/* Three Status Chips */}
        <div className="flex items-center gap-1.5 min-[400px]:gap-2.5 sm:gap-3">
          {CHIP_ORDER.map((status) => {
            const floatCfg = CHIP_FLOAT_CONFIG[status];
            const isTarget = status === activeStatus;
            const glowClass = STATUS_CHIP_STYLES[status].glow;

            return (
              <div
                key={status}
                ref={(el) => {
                  chipRefs.current[status] = el;
                }}
                className="relative flex items-center justify-center"
              >
                <motion.div
                  animate={
                    shouldAnimate
                      ? {
                          y: [
                            0,
                            -floatCfg.distance,
                            floatCfg.distance,
                            0,
                          ],
                        }
                      : { y: 0 }
                  }
                  transition={
                    shouldAnimate
                      ? {
                          duration: floatCfg.duration,
                          delay: floatCfg.delay,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }
                      : { duration: 0.2 }
                  }
                >
                  <motion.div
                    key={
                      isTarget && shouldAnimate
                        ? `pulse-${cycleIndex}`
                        : `rest-${status}`
                    }
                    animate={
                      isTarget && shouldAnimate
                        ? { scale: [1, 1, 1.08, 1] }
                        : { scale: 1 }
                    }
                    transition={
                      isTarget && shouldAnimate
                        ? {
                            duration: LOOP_DURATION_S,
                            times: [0, 0.52, 0.64, 0.8],
                            ease: "easeOut",
                          }
                        : { duration: 0.2 }
                    }
                    className="relative"
                  >
                    {/* Pure transform + opacity glow behind the target chip */}
                    <motion.span
                      key={
                        isTarget && shouldAnimate
                          ? `glow-${cycleIndex}`
                          : `glow-idle-${status}`
                      }
                      animate={
                        isTarget && shouldAnimate
                          ? {
                              opacity: [0, 0, 0.9, 0],
                              scale: [0.95, 0.95, 1.18, 1],
                            }
                          : { opacity: 0, scale: 0.95 }
                      }
                      transition={
                        isTarget && shouldAnimate
                          ? {
                              duration: LOOP_DURATION_S,
                              times: [0, 0.52, 0.64, 0.8],
                              ease: "easeOut",
                            }
                          : { duration: 0.2 }
                      }
                      className={cn(
                        "pointer-events-none absolute -inset-1 rounded-full blur-xs",
                        glowClass
                      )}
                    />
                    <StatusChip status={status} />
                  </motion.div>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
