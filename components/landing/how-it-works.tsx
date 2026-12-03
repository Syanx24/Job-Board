"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Brain, Columns3, KeyRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export function HowItWorks() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      className="w-full border-y border-[#EFECE3] bg-[#F8F5EE] px-5 pt-6 pb-12 sm:px-10 md:py-16"
    >
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-8 md:mb-10">
          <h2 className="mobile-hiw-heading font-bold tracking-tight text-[#111827] max-md:whitespace-nowrap md:text-4xl">
            From inbox to board in three steps.
          </h2>
        </div>

        <div className="relative">
          {/* Desktop scroll-drawn dotted connector line behind cards */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-[16%] left-[16%] z-0 hidden -translate-y-1/2 md:block"
          >
            <div
              className={cn(
                "w-full border-t-2 border-dashed border-[#CBD5E1] transition-[clip-path] duration-1000 ease-out",
                visible
                  ? "[clip-path:inset(0_0%_0_0)]"
                  : "[clip-path:inset(0_100%_0_0)]"
              )}
            />
          </div>

          <div className="relative z-10 grid grid-cols-1 items-stretch gap-5 md:grid-cols-3 md:gap-10">
            {/* Step 1 */}
            <Reveal delay={0} className="flex">
              <div className="relative flex w-full flex-col overflow-hidden rounded-2xl border border-[#EFECE3] bg-white p-5 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
                <div
                  style={{ transitionDelay: "0s" }}
                  className={cn(
                    "absolute top-0 right-0 left-0 h-1 origin-left bg-[#1D4ED8] transition-transform duration-700 ease-out",
                    visible ? "scale-x-100" : "scale-x-0"
                  )}
                />
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8] shadow-2xs">
                      <KeyRound className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-blue-100 bg-blue-50/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D4ED8]">
                      gmail.readonly
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="text-5xl leading-none font-extrabold tracking-[-0.04em] text-blue-100 select-none"
                  >
                    01
                  </span>
                </div>
                <h3 className="mb-1.5 text-lg font-bold tracking-normal text-[#111827]">
                  Connect Gmail
                </h3>
                <p className="text-sm leading-relaxed tracking-normal text-[#4B5563]">
                  Sign in with Google. Read-only access, and we never store
                  full emails.
                </p>
              </div>
            </Reveal>

            {/* Mobile connector 1 -> 2 */}
            <div
              aria-hidden="true"
              className="flex justify-center text-[#9CA3AF] md:hidden"
            >
              <ArrowDown className="h-4 w-4" />
            </div>

            {/* Step 2 */}
            <Reveal delay={0.12} className="flex">
              <div className="relative flex w-full flex-col overflow-hidden rounded-2xl border border-[#EFECE3] bg-white p-5 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
                <div
                  style={{ transitionDelay: "0.12s" }}
                  className={cn(
                    "absolute top-0 right-0 left-0 h-1 origin-left bg-[#F59E0B] transition-transform duration-700 ease-out",
                    visible ? "scale-x-100" : "scale-x-0"
                  )}
                />
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 shadow-2xs">
                      <Brain className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-amber-200/70 bg-amber-50/80 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                      company · role
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="text-5xl leading-none font-extrabold tracking-[-0.04em] text-amber-100 select-none"
                  >
                    02
                  </span>
                </div>
                <h3 className="mb-1.5 text-lg font-bold tracking-normal text-[#111827]">
                  AI reads job emails
                </h3>
                <p className="text-sm leading-relaxed tracking-normal text-[#4B5563]">
                  Pick a date range and sync up to 50 emails. AI pulls out the
                  company, role, and status.
                </p>
              </div>
            </Reveal>

            {/* Mobile connector 2 -> 3 */}
            <div
              aria-hidden="true"
              className="flex justify-center text-[#9CA3AF] md:hidden"
            >
              <ArrowDown className="h-4 w-4" />
            </div>

            {/* Step 3 */}
            <Reveal delay={0.24} className="flex">
              <div className="relative flex w-full flex-col overflow-hidden rounded-2xl border border-[#EFECE3] bg-white p-5 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
                <div
                  style={{ transitionDelay: "0.24s" }}
                  className={cn(
                    "absolute top-0 right-0 left-0 h-1 origin-left bg-[#059669] transition-transform duration-700 ease-out",
                    visible ? "scale-x-100" : "scale-x-0"
                  )}
                />
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#059669] shadow-2xs">
                      <Columns3 className="h-5 w-5" />
                    </div>
                    <span className="flex items-center gap-1 rounded-full border border-emerald-200/70 bg-emerald-50/80 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#059669]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="text-5xl leading-none font-extrabold tracking-[-0.04em] text-emerald-100 select-none"
                  >
                    03
                  </span>
                </div>
                <h3 className="mb-1.5 text-lg font-bold tracking-normal text-[#111827]">
                  Board updates itself
                </h3>
                <p className="text-sm leading-relaxed tracking-normal text-[#4B5563]">
                  Cards move forward on their own, from Applied to Offer. Unsure
                  ones go to{" "}
                  <span className="font-semibold text-[#111827]">
                    Confirm Stage
                  </span>{" "}
                  for a quick check.
                </p>
              </div>
            </Reveal>
          </div>

          {/* Desktop directional arrow pills in the 2 gaps between cards */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1/2 left-[calc(33.333%-0.35rem)] z-20 hidden -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#EFECE3] bg-white p-1.5 text-[#6B7280] shadow-xs transition-all delay-300 duration-500 md:flex",
              visible ? "scale-100 opacity-100" : "scale-75 opacity-0"
            )}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1/2 left-[calc(66.666%+0.35rem)] z-20 hidden -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#EFECE3] bg-white p-1.5 text-[#6B7280] shadow-xs transition-all delay-500 duration-500 md:flex",
              visible ? "scale-100 opacity-100" : "scale-75 opacity-0"
            )}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>
    </section>
  );
}
