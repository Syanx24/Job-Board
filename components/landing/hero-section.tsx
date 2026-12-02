"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, MailCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Hero loop timing controls (in milliseconds).
 * Increase `speedScale` (e.g. 1.25) to slow the whole animation down,
 * or decrease it (e.g. 0.8) to speed it up.
 */
export const HERO_TIMING = {
  speedScale: 1,
  emailTravelMs: 800,
  readingHoldMs: 950,
  lineFadeInMs: 300,
  lineFadeOutMs: 500,
  sceneHoldMs: 1200,
  figmaConfirmDelayMs: 1450,
  betweenSceneRestMs: 950,
  loopResetRestMs: 850,
} as const;

type SceneId = "meta" | "stripe" | "figma" | null;
type EmailTravelPhase = "hidden" | "start" | "center" | "absorbed";
type ChipStage = "Applied" | "Interview" | "Offer" | "Not sure" | "Assessment";

interface HeroAnimState {
  activeScene: SceneId;
  emailPhase: EmailTravelPhase;
  isReading: boolean;
  pulseKey: number;
  highlightedLine: SceneId;
  metaStage: ChipStage;
  metaPopKey: number;
  showMetaRound: boolean;
  stripeStage: ChipStage;
  stripePopKey: number;
  showStripeGlow: boolean;
  figmaStage: ChipStage;
  figmaPopKey: number;
  showFigmaHint: boolean;
}

const INITIAL_REST_STATE: HeroAnimState = {
  activeScene: null,
  emailPhase: "hidden",
  isReading: false,
  pulseKey: 0,
  highlightedLine: null,
  metaStage: "Applied",
  metaPopKey: 0,
  showMetaRound: false,
  stripeStage: "Applied",
  stripePopKey: 0,
  showStripeGlow: false,
  figmaStage: "Applied",
  figmaPopKey: 0,
  showFigmaHint: false,
};

const REDUCED_MOTION_STILL_STATE: HeroAnimState = {
  ...INITIAL_REST_STATE,
  metaStage: "Interview",
  stripeStage: "Offer",
  figmaStage: "Assessment",
};

interface SampleEmail {
  sender: string;
  subject: string;
  snippet: string;
}

const SAMPLE_EMAILS: Record<Exclude<SceneId, null>, SampleEmail> = {
  meta: {
    sender: "recruiting@meta",
    subject: "Interview invitation",
    snippet: "We'd like to schedule an interview for the Backend Intern role.",
  },
  stripe: {
    sender: "talent@stripe",
    subject: "Your offer from Stripe",
    snippet: "We're pleased to extend you an offer.",
  },
  figma: {
    sender: "team@figma",
    subject: "Quick follow-up",
    snippet: "Thanks for your interest. Let's find time to chat.",
  },
};

const STAGE_PILL_STYLES: Record<
  ChipStage,
  { badge: string; dot: string }
> = {
  Applied: {
    badge: "border-blue-200 bg-blue-50 text-[#1D4ED8]",
    dot: "bg-[#1D4ED8]",
  },
  Interview: {
    badge: "border-amber-200 bg-amber-50 text-amber-900",
    dot: "bg-[#F59E0B]",
  },
  Offer: {
    badge: "border-[#059669]/25 bg-[#D1FAE5] text-[#059669]",
    dot: "bg-[#059669]",
  },
  "Not sure": {
    badge: "border-violet-200/80 bg-[#F3F4F6] text-[#4B5563]",
    dot: "bg-[#6B7280]",
  },
  Assessment: {
    badge: "border-violet-200 bg-violet-50 text-violet-700",
    dot: "bg-violet-600",
  },
};

function scaleMs(ms: number): number {
  return Math.round(ms * HERO_TIMING.speedScale);
}

function StagePill({
  stage,
  popKey,
}: {
  stage: ChipStage;
  popKey: number;
}) {
  const style = STAGE_PILL_STYLES[stage];
  return (
    <span
      key={`${stage}-${popKey}`}
      className={cn(
        "flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[11px] font-bold tracking-wider uppercase shadow-xs transition-colors duration-300",
        popKey > 0 && "animate-pill-pop",
        style.badge
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {stage}
    </span>
  );
}

function getEmailCardTransform(
  scene: SceneId,
  phase: EmailTravelPhase,
  mobile: boolean
): { transform: string; opacity: number; transition: string } {
  if (!scene || phase === "hidden") {
    return {
      transform: "translate3d(0px, -16px, 0) scale(0.9)",
      opacity: 0,
      transition: "none",
    };
  }

  const startOffset = mobile
    ? scene === "meta"
      ? "translate3d(96px, -24px, 0)"
      : "translate3d(-96px, -24px, 0)"
    : scene === "meta"
      ? "translate3d(178px, -74px, 0)"
      : scene === "stripe"
        ? "translate3d(-178px, -74px, 0)"
        : "translate3d(-158px, 64px, 0)";

  if (phase === "start") {
    return {
      transform: `${startOffset} scale(0.92)`,
      opacity: 0,
      transition: "none",
    };
  }

  if (phase === "center") {
    return {
      transform: "translate3d(0px, -14px, 0) scale(1)",
      opacity: 1,
      transition: `transform ${scaleMs(HERO_TIMING.emailTravelMs)}ms cubic-bezier(0.4, 0, 0.2, 1), opacity 260ms ease`,
    };
  }

  return {
    transform: "translate3d(0px, -14px, 0) scale(0.42)",
    opacity: 0,
    transition: "transform 240ms ease-in, opacity 220ms ease-in",
  };
}

export function HeroSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const parallaxRafRef = useRef<number | null>(null);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [canParallax, setCanParallax] = useState(false);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  const [anim, setAnim] = useState<HeroAnimState>(INITIAL_REST_STATE);

  // Detect reduced motion, viewport size, pointer type, tab visibility, and intersection
  useEffect(() => {
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    const finePointerQuery = window.matchMedia("(pointer: fine)");

    const syncEnvironment = () => {
      const reduced = reducedQuery.matches;
      const desktop = desktopQuery.matches;
      const finePointer = finePointerQuery.matches;
      setPrefersReducedMotion(reduced);
      setIsMobile(!desktop);
      setCanParallax(!reduced && desktop && finePointer);
      if (reduced) {
        setParallax({ x: 0, y: 0 });
      }
    };

    const handleVisibility = () => {
      setIsTabVisible(!document.hidden);
    };

    syncEnvironment();
    handleVisibility();

    reducedQuery.addEventListener("change", syncEnvironment);
    desktopQuery.addEventListener("change", syncEnvironment);
    finePointerQuery.addEventListener("change", syncEnvironment);
    document.addEventListener("visibilitychange", handleVisibility);

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.05 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => {
      reducedQuery.removeEventListener("change", syncEnvironment);
      desktopQuery.removeEventListener("change", syncEnvironment);
      finePointerQuery.removeEventListener("change", syncEnvironment);
      document.removeEventListener("visibilitychange", handleVisibility);
      observer.disconnect();
      if (parallaxRafRef.current !== null) {
        cancelAnimationFrame(parallaxRafRef.current);
      }
    };
  }, []);

  // Main 3-scene (desktop) / 2-scene (mobile) animation scheduler
  useEffect(() => {
    if (prefersReducedMotion || !isInView || !isTabVisible) {
      return;
    }

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let raf1: number | null = null;
    let raf2: number | null = null;
    let cancelled = false;

    const after = (delayMs: number, fn: () => void) => {
      const id = setTimeout(() => {
        if (!cancelled) fn();
      }, scaleMs(delayMs));
      timers.push(id);
    };

    const runLoop = () => {
      if (cancelled) return;

      const travel = HERO_TIMING.emailTravelMs;
      const read = HERO_TIMING.readingHoldMs;
      const hold = HERO_TIMING.sceneHoldMs;
      const rest = HERO_TIMING.betweenSceneRestMs;

      // Reset cleanly to resting stages at start of loop
      setAnim((prev) => ({
        ...INITIAL_REST_STATE,
        pulseKey: prev.pulseKey,
      }));

      // --- SCENE 1: META (Applied -> Interview + Meta · Round 3) ---
      let t = 250;
      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          activeScene: "meta",
          emailPhase: "start",
        }));
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            if (!cancelled) {
              setAnim((prev) => ({ ...prev, emailPhase: "center" }));
            }
          });
        });
      });

      t += travel;
      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          emailPhase: "absorbed",
          isReading: true,
          pulseKey: prev.pulseKey + 1,
        }));
      });

      after(t + 150, () => {
        setAnim((prev) => ({ ...prev, highlightedLine: "meta" }));
      });

      after(t + 520, () => {
        setAnim((prev) => ({
          ...prev,
          metaStage: "Interview",
          metaPopKey: prev.metaPopKey + 1,
          showMetaRound: true,
        }));
      });

      t += read;
      after(t, () => {
        setAnim((prev) => ({ ...prev, isReading: false, emailPhase: "hidden" }));
      });

      t += hold;
      after(t - HERO_TIMING.lineFadeOutMs, () => {
        setAnim((prev) => ({ ...prev, highlightedLine: null }));
      });

      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          activeScene: null,
          showMetaRound: false,
        }));
      });

      // --- SCENE 2: STRIPE (Applied -> Offer + subtle green glow) ---
      t += rest;
      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          activeScene: "stripe",
          emailPhase: "start",
        }));
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            if (!cancelled) {
              setAnim((prev) => ({ ...prev, emailPhase: "center" }));
            }
          });
        });
      });

      t += travel;
      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          emailPhase: "absorbed",
          isReading: true,
          pulseKey: prev.pulseKey + 1,
        }));
      });

      after(t + 150, () => {
        setAnim((prev) => ({ ...prev, highlightedLine: "stripe" }));
      });

      after(t + 520, () => {
        setAnim((prev) => ({
          ...prev,
          stripeStage: "Offer",
          stripePopKey: prev.stripePopKey + 1,
          showStripeGlow: true,
        }));
      });

      t += read;
      after(t, () => {
        setAnim((prev) => ({ ...prev, isReading: false, emailPhase: "hidden" }));
      });

      t += hold;
      after(t - HERO_TIMING.lineFadeOutMs, () => {
        setAnim((prev) => ({
          ...prev,
          highlightedLine: null,
          showStripeGlow: false,
        }));
      });

      after(t, () => {
        setAnim((prev) => ({ ...prev, activeScene: null }));
      });

      if (isMobile) {
        // Shortened 2-scene loop on mobile
        t += HERO_TIMING.loopResetRestMs;
        after(t, () => {
          setAnim((prev) => ({
            ...prev,
            metaStage: "Applied",
            stripeStage: "Applied",
          }));
        });
        after(t + 500, runLoop);
        return;
      }

      // --- SCENE 3: FIGMA (Applied -> Not sure + hint -> Assessment) ---
      t += rest;
      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          activeScene: "figma",
          emailPhase: "start",
        }));
        raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => {
            if (!cancelled) {
              setAnim((prev) => ({ ...prev, emailPhase: "center" }));
            }
          });
        });
      });

      t += travel;
      after(t, () => {
        setAnim((prev) => ({
          ...prev,
          emailPhase: "absorbed",
          isReading: true,
          pulseKey: prev.pulseKey + 1,
        }));
      });

      after(t + 150, () => {
        setAnim((prev) => ({ ...prev, highlightedLine: "figma" }));
      });

      after(t + 520, () => {
        setAnim((prev) => ({
          ...prev,
          figmaStage: "Not sure",
          figmaPopKey: prev.figmaPopKey + 1,
          showFigmaHint: true,
        }));
      });

      after(t + read, () => {
        setAnim((prev) => ({ ...prev, isReading: false, emailPhase: "hidden" }));
      });

      const figmaConfirmAt = t + 520 + HERO_TIMING.figmaConfirmDelayMs;
      after(figmaConfirmAt, () => {
        setAnim((prev) => ({
          ...prev,
          showFigmaHint: false,
          figmaStage: "Assessment",
          figmaPopKey: prev.figmaPopKey + 1,
        }));
      });

      const scene3End = figmaConfirmAt + 950;
      after(scene3End - HERO_TIMING.lineFadeOutMs, () => {
        setAnim((prev) => ({ ...prev, highlightedLine: null }));
      });

      after(scene3End, () => {
        setAnim((prev) => ({ ...prev, activeScene: null }));
      });

      // Soft return to resting state and restart loop
      after(scene3End + 450, () => {
        setAnim((prev) => ({
          ...prev,
          metaStage: "Applied",
          stripeStage: "Applied",
          figmaStage: "Applied",
        }));
      });

      after(scene3End + HERO_TIMING.loopResetRestMs, runLoop);
    };

    runLoop();

    return () => {
      cancelled = true;
      for (const id of timers) {
        clearTimeout(id);
      }
      if (raf1 !== null) cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
    };
  }, [prefersReducedMotion, isInView, isTabVisible, isMobile]);

  const displayState = prefersReducedMotion ? REDUCED_MOTION_STILL_STATE : anim;

  const handleMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (!canParallax || !sectionRef.current) return;

    const rect = sectionRef.current.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

    if (parallaxRafRef.current !== null) {
      cancelAnimationFrame(parallaxRafRef.current);
    }
    parallaxRafRef.current = requestAnimationFrame(() => {
      setParallax({ x: nx, y: ny });
    });
  };

  const handleMouseLeave = () => {
    if (!canParallax) return;
    setParallax({ x: 0, y: 0 });
  };

  const getParallaxStyle = (strengthX: number, strengthY: number): CSSProperties => {
    if (!canParallax) return {};
    return {
      transform: `translate3d(${(parallax.x * strengthX).toFixed(1)}px, ${(
        parallax.y * strengthY
      ).toFixed(1)}px, 0)`,
      transition: "transform 280ms ease-out",
    };
  };

  const activeEmail = displayState.activeScene
    ? SAMPLE_EMAILS[displayState.activeScene]
    : null;
  const emailCardMotion = getEmailCardTransform(
    displayState.activeScene,
    displayState.emailPhase,
    isMobile
  );

  const lineTransition = (highlighted: boolean): CSSProperties => ({
    opacity: highlighted ? 1 : 0,
    transition: `opacity ${scaleMs(
      highlighted ? HERO_TIMING.lineFadeInMs : HERO_TIMING.lineFadeOutMs
    )}ms ease`,
  });

  return (
    <section
      ref={sectionRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex min-h-[calc(100svh-4rem)] w-full flex-col items-center justify-between overflow-hidden bg-[#FDFBF7] px-5 pt-4 pb-5 sm:px-10 lg:pt-6 lg:pb-6"
    >
      {/* Warm Radiant Sun & Cobalt Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 h-[540px] w-[540px] -translate-x-1/2 rounded-full bg-gradient-to-b from-[#FDE047]/25 via-[#F59E0B]/10 to-transparent blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 -left-24 h-72 w-72 rounded-full bg-[#FECDD3]/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-[#1D4ED8]/10 blur-3xl"
      />

      {/* Faint Pink & Lavender Background Curves */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]"
        fill="none"
        preserveAspectRatio="none"
        viewBox="0 0 1440 760"
      >
        <path
          d="M-100,700 C300,670 480,450 620,375 C800,275 1020,540 1540,320"
          stroke="#1D4ED8"
          strokeLinecap="round"
          strokeWidth="48"
        />
        <path
          d="M-100,700 C300,670 480,450 620,375 C800,275 1020,540 1540,320"
          stroke="#FECDD3"
          strokeDasharray="12 18"
          strokeLinecap="round"
          strokeWidth="58"
          style={{ opacity: 0.45 }}
        />
      </svg>

      {/* Main Centered Hero Container */}
      <div className="relative z-10 my-auto flex w-full max-w-5xl flex-col items-center text-center">
        {/* Decorative Animated Orbit Stage (Hidden from screen readers) */}
        <div aria-hidden="true" className="relative mb-4 w-full max-w-[820px]">
          {/* Desktop Orbit (4 chips + dotted lines + center emblem + sliding email) */}
          <div className="relative hidden h-[228px] w-full md:block lg:h-[248px]">
            {/* Faint Dotted Connector Lines */}
            <svg
              viewBox="0 0 820 248"
              fill="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {/* Base faint lines (~15% opacity) */}
              <line
                x1="150"
                y1="52"
                x2="370"
                y2="108"
                stroke="#6B7280"
                strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
              <line
                x1="670"
                y1="52"
                x2="450"
                y2="108"
                stroke="#6B7280"
                strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
              <line
                x1="176"
                y1="174"
                x2="372"
                y2="132"
                stroke="#6B7280"
                strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
              <line
                x1="652"
                y1="194"
                x2="448"
                y2="132"
                stroke="#6B7280"
                strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />

              {/* Highlight overlays */}
              <line
                x1="670"
                y1="52"
                x2="450"
                y2="108"
                stroke="#1D4ED8"
                strokeWidth="2"
                strokeDasharray="4 6"
                style={lineTransition(displayState.highlightedLine === "meta")}
              />
              <line
                x1="150"
                y1="52"
                x2="370"
                y2="108"
                stroke="#059669"
                strokeWidth="2"
                strokeDasharray="4 6"
                style={lineTransition(displayState.highlightedLine === "stripe")}
              />
              <line
                x1="176"
                y1="174"
                x2="372"
                y2="132"
                stroke="#6D28D9"
                strokeWidth="2"
                strokeDasharray="4 6"
                style={lineTransition(displayState.highlightedLine === "figma")}
              />
            </svg>

            {/* Top-Left Orbit Chip: Stripe */}
            <div
              className="pointer-events-none absolute top-[10%] left-[4%]"
              style={getParallaxStyle(-5, -4)}
            >
              <div
                className={cn(
                  "relative flex items-center gap-2 rounded-full p-1 transition-shadow duration-500",
                  !prefersReducedMotion && "animate-tag-float",
                  displayState.showStripeGlow &&
                    "shadow-[0_0_0_6px_rgba(16,185,129,0.16)]"
                )}
                style={{
                  animationPlayState:
                    displayState.activeScene === "stripe" ? "paused" : "running",
                }}
              >
                <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-[#D1FAE5] bg-white shadow-sm">
                  <Image
                    src="/images/landing/logos/Stripe.png"
                    alt=""
                    width={44}
                    height={44}
                    className="h-full w-full object-cover"
                  />
                </div>
                <StagePill
                  stage={displayState.stripeStage}
                  popKey={displayState.stripePopKey}
                />
              </div>
            </div>

            {/* Bottom-Left Orbit Chip: Figma */}
            <div
              className="pointer-events-none absolute bottom-[10%] left-[6%]"
              style={getParallaxStyle(-4, 5)}
            >
              <div
                className={cn(
                  "relative flex flex-col items-start gap-1.5",
                  !prefersReducedMotion && "animate-tag-float-alt"
                )}
                style={{
                  animationDelay: "-2.2s",
                  animationPlayState:
                    displayState.activeScene === "figma" ? "paused" : "running",
                }}
              >
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#EFECE3] bg-white shadow-sm">
                    <Image
                      src="/images/landing/logos/figma.png"
                      alt=""
                      width={40}
                      height={40}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <StagePill
                    stage={displayState.figmaStage}
                    popKey={displayState.figmaPopKey}
                  />
                </div>

                {/* Human-review confirmation hint bubble */}
                <div
                  className={cn(
                    "rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#374151] shadow-sm transition-all duration-300",
                    displayState.showFigmaHint
                      ? "translate-y-0 opacity-100"
                      : "translate-y-1 opacity-0"
                  )}
                >
                  AI wasn&apos;t sure. You confirm it.
                </div>
              </div>
            </div>

            {/* Top-Right Orbit Chip: Meta */}
            <div
              className="pointer-events-none absolute top-[10%] right-[4%]"
              style={getParallaxStyle(6, -4)}
            >
              <div
                className={cn(
                  "flex flex-col items-end gap-1.5",
                  !prefersReducedMotion && "animate-tag-float-alt"
                )}
                style={{
                  animationDelay: "-1.4s",
                  animationPlayState:
                    displayState.activeScene === "meta" ? "paused" : "running",
                }}
              >
                <div className="flex items-center gap-2">
                  <StagePill
                    stage={displayState.metaStage}
                    popKey={displayState.metaPopKey}
                  />
                  <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-[#FEF08A] bg-white p-2 shadow-sm">
                    <Image
                      src="/images/landing/logos/meta.png"
                      alt=""
                      width={28}
                      height={28}
                      className="h-full w-full object-contain"
                    />
                  </div>
                </div>
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-full border border-[#374151] bg-[#111827] px-3 py-0.5 text-[11px] font-medium text-white shadow-md transition-all duration-300",
                    displayState.showMetaRound
                      ? "translate-y-0 opacity-100"
                      : "-translate-y-1 opacity-0"
                  )}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
                  <span>Meta · Round 3</span>
                </div>
              </div>
            </div>

            {/* Bottom-Right Orbit Chip: Vercel (calm reference, stays Applied) */}
            <div
              className="pointer-events-none absolute right-[6%] bottom-[12%]"
              style={getParallaxStyle(4, 5)}
            >
              <div
                className={cn(
                  "flex items-center gap-2",
                  !prefersReducedMotion && "animate-tag-float"
                )}
                style={{ animationDelay: "-3.6s" }}
              >
                <StagePill stage="Applied" popKey={0} />
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#EFECE3] bg-white shadow-sm">
                  <Image
                    src="/images/landing/logos/vercel.png"
                    alt=""
                    width={40}
                    height={40}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Center Emblem + Label */}
            <div className="absolute top-[46%] left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
              <div
                key={displayState.pulseKey}
                className={cn(
                  "relative",
                  displayState.pulseKey > 0 && "animate-hero-pulse"
                )}
              >
                <div className="absolute -inset-3 rounded-full bg-gradient-to-tr from-[#F59E0B] via-[#FBBF24] to-[#FEF08A] opacity-70 blur-md" />
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-b from-[#1D4ED8] to-[#0F2E78] p-1 shadow-[0_14px_32px_rgba(245,158,11,0.28)] lg:h-24 lg:w-24">
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-tr from-amber-50 via-white to-sky-50">
                    <MailCheck className="h-9 w-9 text-[#1D4ED8] lg:h-10 lg:w-10" />
                  </div>
                </div>
              </div>
              <div className="relative z-10 mt-2.5 flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-[#111827] px-3 py-1 font-mono text-[10px] font-bold tracking-wider whitespace-nowrap text-[#FEF08A] uppercase shadow-md">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    displayState.isReading
                      ? "bg-[#60A5FA]"
                      : "animate-pulse bg-[#FBBF24]"
                  )}
                />
                {displayState.isReading ? "READING..." : "SYNC INBOX"}
              </div>
            </div>

            {/* Traveling Sample Email Card (Desktop) */}
            {activeEmail && (
              <div
                style={emailCardMotion}
                className="pointer-events-none absolute top-[46%] left-1/2 z-20 w-56 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[#EFECE3] bg-white p-2.5 text-left shadow-[0_16px_34px_-10px_rgba(17,24,39,0.2)]"
              >
                <p className="truncate font-mono text-[10px] font-semibold text-[#1D4ED8]">
                  {activeEmail.sender}
                </p>
                <p className="mt-0.5 truncate text-xs font-bold text-[#111827]">
                  {activeEmail.subject}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#6B7280]">
                  {activeEmail.snippet}
                </p>
              </div>
            )}
          </div>

          {/* Mobile Orbit (< 768px): 2 chips (Stripe + Meta) + smaller center icon */}
          <div className="relative mx-auto flex h-[146px] w-full max-w-[360px] items-center justify-between md:hidden">
            <svg
              viewBox="0 0 360 146"
              fill="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <line
                x1="64"
                y1="56"
                x2="148"
                y2="62"
                stroke="#6B7280"
                strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
              <line
                x1="296"
                y1="56"
                x2="212"
                y2="62"
                stroke="#6B7280"
                strokeOpacity="0.15"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
              <line
                x1="64"
                y1="56"
                x2="148"
                y2="62"
                stroke="#059669"
                strokeWidth="2"
                strokeDasharray="4 6"
                style={lineTransition(displayState.highlightedLine === "stripe")}
              />
              <line
                x1="296"
                y1="56"
                x2="212"
                y2="62"
                stroke="#1D4ED8"
                strokeWidth="2"
                strokeDasharray="4 6"
                style={lineTransition(displayState.highlightedLine === "meta")}
              />
            </svg>

            {/* Mobile Left Chip: Stripe */}
            <div className="relative z-10 flex flex-col items-center gap-1">
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-[#D1FAE5] bg-white shadow-sm transition-shadow duration-500",
                  displayState.showStripeGlow &&
                    "shadow-[0_0_0_5px_rgba(16,185,129,0.16)]"
                )}
              >
                <Image
                  src="/images/landing/logos/Stripe.png"
                  alt=""
                  width={36}
                  height={36}
                  className="h-full w-full object-cover"
                />
              </div>
              <StagePill
                stage={displayState.stripeStage}
                popKey={displayState.stripePopKey}
              />
            </div>

            {/* Mobile Center Icon */}
            <div className="relative z-10 flex flex-col items-center">
              <div
                key={`m-${displayState.pulseKey}`}
                className={cn(
                  "relative",
                  displayState.pulseKey > 0 && "animate-hero-pulse"
                )}
              >
                <div className="absolute -inset-2 rounded-full bg-gradient-to-tr from-[#F59E0B] via-[#FBBF24] to-[#FEF08A] opacity-65 blur-sm" />
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-b from-[#1D4ED8] to-[#0F2E78] p-1 shadow-md">
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-tr from-amber-50 via-white to-sky-50">
                    <MailCheck className="h-7 w-7 text-[#1D4ED8]" />
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1 rounded-full border border-amber-400/40 bg-[#111827] px-2.5 py-0.5 font-mono text-[9px] font-bold tracking-wider whitespace-nowrap text-[#FEF08A] uppercase shadow-sm">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    displayState.isReading
                      ? "bg-[#60A5FA]"
                      : "animate-pulse bg-[#FBBF24]"
                  )}
                />
                {displayState.isReading ? "READING..." : "SYNC INBOX"}
              </div>
            </div>

            {/* Mobile Right Chip: Meta */}
            <div className="relative z-10 flex flex-col items-center gap-1">
              <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-[#FEF08A] bg-white p-1.5 shadow-sm">
                <Image
                  src="/images/landing/logos/meta.png"
                  alt=""
                  width={24}
                  height={24}
                  className="h-full w-full object-contain"
                />
              </div>
              <StagePill
                stage={displayState.metaStage}
                popKey={displayState.metaPopKey}
              />
            </div>

            {/* Traveling Sample Email Card (Mobile) */}
            {activeEmail && displayState.activeScene !== "figma" && (
              <div
                style={emailCardMotion}
                className="pointer-events-none absolute top-[42%] left-1/2 z-20 w-44 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-[#EFECE3] bg-white p-2 text-left shadow-lg"
              >
                <p className="truncate font-mono text-[9px] font-semibold text-[#1D4ED8]">
                  {activeEmail.sender}
                </p>
                <p className="truncate text-[11px] font-bold text-[#111827]">
                  {activeEmail.subject}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Readable Headline & Supporting Line */}
        <h1 className="mb-5 flex flex-col items-center">
          <span
            className={cn(
              "mb-2.5 text-2xl leading-[1.1] font-extrabold tracking-[-0.03em] text-[#111827] sm:text-4xl sm:whitespace-nowrap lg:text-[3.1rem]",
              !prefersReducedMotion && "animate-hero-1"
            )}
          >
            Never lose a recruiter email again
          </span>
          <span
            className={cn(
              "text-base leading-[1.3] font-medium tracking-normal text-[#4B5563] sm:text-xl lg:text-[1.35rem]",
              !prefersReducedMotion && "animate-hero-2"
            )}
          >
            AI reads your Gmail and updates your board for you.
          </span>
        </h1>

        {/* CTA + Trust Line */}
        <div
          className={cn(
            "flex flex-col items-center gap-3",
            !prefersReducedMotion && "animate-hero-cta"
          )}
        >
          <Link
            href="/sign-up"
            className="group flex h-12 items-center justify-center gap-3 rounded-full border border-blue-400/30 bg-[#1D4ED8] px-7 py-3 text-base font-semibold text-white shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1E40AF] hover:shadow-[0_10px_26px_rgba(29,78,216,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FDFBF7] active:translate-y-0"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white p-1 shadow-xs">
              <svg className="h-full w-full" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z"
                  fill="#4285F4"
                />
                <path
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                  fill="#34A853"
                />
                <path
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.99 0 12s.45 3.83 1.25 5.42l4.03-3.15z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  fill="#EA4335"
                />
              </svg>
            </span>
            <span className="tracking-wide">Connect Gmail</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>

          <p className="text-xs font-medium text-[#6B7280]">
            Read-only access. Disconnect and delete your data anytime.
          </p>
        </div>
      </div>

      {/* Bottom Scroll Chevron */}
      <a
        href="#how-it-works"
        aria-label="Scroll to how it works"
        className={cn(
          "relative z-10 mt-4 flex h-8 w-8 items-center justify-center rounded-full border border-amber-200 bg-white/85 text-[#1D4ED8] shadow-xs transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
          !prefersReducedMotion && "animate-hero-chevron"
        )}
      >
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </a>
    </section>
  );
}
