"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ClosingFaq } from "@/components/landing/closing-faq";
import { FooterCtaVisual } from "@/components/landing/footer-cta-visual";
import { SignInDisabledDialog } from "@/components/landing/sign-in-disabled-dialog";
import { SIGN_IN_ENABLED } from "@/lib/auth-flags";
import { cn } from "@/lib/utils";

const HEADLINE_SENTENCES = [
  "Stop chasing emails.",
  "Let your board update itself.",
] as const;
const SUPPORTING_LINE =
  "Connect once. Every application, tracked automatically.";
const TRUST_LINE_SENTENCES = [
  "Read-only Gmail access.",
  "Your data stays yours.",
  "Built for job tracking.",
] as const;

export function ClosingCtaSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [isInView, setIsInView] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [signInDialogOpen, setSignInDialogOpen] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setPrefersReducedMotion(mediaQuery.matches);
    updateMotion();
    mediaQuery.addEventListener("change", updateMotion);

    const updateVisibility = () => {
      setIsTabVisible(document.visibilityState === "visible");
    };
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);

    const sectionEl = sectionRef.current;
    let observer: IntersectionObserver | undefined;
    if (sectionEl && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          setIsInView(Boolean(entry?.isIntersecting));
        },
        { threshold: 0.15 }
      );
      observer.observe(sectionEl);
    }

    return () => {
      mediaQuery.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
      observer?.disconnect();
    };
  }, []);

  const shouldAnimateShine =
    isInView && isTabVisible && !prefersReducedMotion;

  return (
    <section
      ref={sectionRef}
      className="relative flex w-full flex-col items-center overflow-hidden bg-[#FDFBF7] px-5 pt-8 pb-16 text-center sm:px-10 md:pt-10 md:pb-24"
    >
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center">
        <FooterCtaVisual />

        <h2 className="mobile-closing-heading mb-4 w-full font-extrabold tracking-tight text-[#111827] md:text-[clamp(1.75rem,3.6vw+0.85rem,3rem)] md:leading-[1.15]">
          <span className="block whitespace-nowrap">
            {HEADLINE_SENTENCES[0]}
          </span>{" "}
          <span className="block whitespace-nowrap">
            {HEADLINE_SENTENCES[1]}
          </span>
        </h2>

        <p className="mobile-closing-subtitle mb-8 max-w-lg leading-relaxed text-[#4B5563] max-md:w-max max-md:self-center max-md:whitespace-nowrap md:text-balance md:text-lg">
          {SUPPORTING_LINE}
        </p>

        {/* Button */}
        <div className="relative flex w-full max-w-xs items-center justify-center sm:w-auto sm:max-w-none">
          {(() => {
            const ctaClassName = cn(
              "group relative z-10 flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 overflow-hidden rounded-full border border-blue-400/30 bg-[#1D4ED8] px-7 py-3 text-base font-semibold text-white shadow-none transition-all duration-200 hover:bg-[#1E40AF] hover:shadow-[0_10px_26px_rgba(29,78,216,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FDFBF7] sm:w-auto sm:px-9",
              !prefersReducedMotion &&
                "hover:-translate-y-0.5 focus-visible:-translate-y-0.5 active:translate-y-0"
            );
            const ctaContent = (
              <>
                {shouldAnimateShine && (
                  <span
                    aria-hidden="true"
                    className="animate-cta-shine pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  />
                )}

                <span
                  aria-hidden="true"
                  className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white p-1 shadow-xs"
                >
                  <svg
                    className="h-full w-full"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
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

                <span className="relative z-10 tracking-wide">
                  Connect Gmail
                </span>

                <ArrowRight
                  aria-hidden="true"
                  className={cn(
                    "relative z-10 h-4 w-4 transition-transform duration-200",
                    !prefersReducedMotion &&
                      "group-hover:translate-x-1 group-focus-visible:translate-x-1"
                  )}
                />
              </>
            );
            return SIGN_IN_ENABLED ? (
              <Link href="/sign-up" className={ctaClassName}>
                {ctaContent}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setSignInDialogOpen(true)}
                className={ctaClassName}
              >
                {ctaContent}
              </button>
            );
          })()}
        </div>

        <p className="mt-4 w-full text-balance font-mono text-xs leading-relaxed text-[#4B5563]">
          {TRUST_LINE_SENTENCES.map((sentence, index) => (
            <span key={sentence}>
              {index > 0 ? " " : null}
              <span className="inline-block whitespace-nowrap">{sentence}</span>
            </span>
          ))}
        </p>

        <ClosingFaq />
      </div>
      <SignInDisabledDialog
        open={signInDialogOpen}
        onOpenChange={setSignInDialogOpen}
      />
    </section>
  );
}
