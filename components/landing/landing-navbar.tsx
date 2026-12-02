"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { Menu } from "lucide-react";
import { BrandIcon } from "@/components/brand-logo";
import { ClerkUserButton } from "@/components/clerk-user-button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const SHOW_PRIVACY_LINK = false;
const SCROLL_THRESHOLD_PX = 8;

const SECTION_IDS = {
  howItWorks: "how-it-works",
  preview: "preview",
  faqs: "faqs",
} as const;

type SectionId = (typeof SECTION_IDS)[keyof typeof SECTION_IDS];

interface NavSectionItem {
  id: SectionId;
  label: string;
}

const NAV_SECTIONS: NavSectionItem[] = [
  { id: SECTION_IDS.howItWorks, label: "How it works" },
  { id: SECTION_IDS.preview, label: "Board preview" },
  { id: SECTION_IDS.faqs, label: "FAQs" },
];

const FOCUS_RING_CLASS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FDFBF7]";

function useNavScrolled(thresholdPx: number): boolean {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const isPast = window.scrollY > thresholdPx;
      setScrolled((prev) => (prev === isPast ? prev : isPast));
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [thresholdPx]);

  return scrolled;
}

function useActiveSection(
  sectionIds: readonly SectionId[],
  isAtTop: boolean
): SectionId | null {
  const [intersectingId, setIntersectingId] = useState<SectionId | null>(null);
  const visibleMapRef = useRef<Map<SectionId, boolean>>(new Map());

  useEffect(() => {
    const elements = sectionIds
      .map((id) => ({ id, el: document.getElementById(id) }))
      .filter((item): item is { id: SectionId; el: HTMLElement } =>
        Boolean(item.el)
      );

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id as SectionId;
          visibleMapRef.current.set(id, entry.isIntersecting);
        }

        const firstVisible = sectionIds.find((id) =>
          visibleMapRef.current.get(id)
        );
        setIntersectingId(firstVisible ?? null);
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: 0,
      }
    );

    for (const { el } of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sectionIds]);

  return isAtTop ? null : intersectingId;
}

function getScrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: getScrollBehavior() });
}

function scrollToSection(id: SectionId) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
}

const SECTION_ID_LIST: readonly SectionId[] = [
  SECTION_IDS.howItWorks,
  SECTION_IDS.preview,
];

export function LandingNavbar() {
  const { isLoaded, isSignedIn } = useAuth();
  const scrolled = useNavScrolled(SCROLL_THRESHOLD_PX);
  const activeSection = useActiveSection(SECTION_ID_LIST, !scrolled);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="fixed top-0 right-0 left-0 z-50 h-16">
      {/* Opacity-only backdrop fade on scroll */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 border-b border-[#E5E7EB]/80 bg-[#FDFBF7]/90 backdrop-blur-md transition-opacity duration-200 ease-out",
          scrolled ? "opacity-100" : "opacity-0"
        )}
      />

      <div className="relative mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-10">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            scrollToTop();
          }}
          aria-label="Job Board home"
          className={cn(
            "inline-flex items-center gap-2.5 rounded-lg py-1 pr-1 transition-opacity hover:opacity-90",
            FOCUS_RING_CLASS
          )}
        >
          <BrandIcon size={30} />
          <span className="text-lg font-extrabold tracking-tight text-[#111827]">
            Job <span className="text-[#1A2BFF]">Board</span>
          </span>
        </a>

        <div className="flex items-center gap-3 md:gap-6">
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 md:flex"
          >
            {NAV_SECTIONS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className={cn(
                    "group relative rounded-sm py-1 text-sm font-medium transition-colors duration-150",
                    "after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:origin-left after:rounded-full after:bg-[#111827] after:transition-transform after:duration-150",
                    isActive
                      ? "font-semibold text-[#111827] after:scale-x-100"
                      : "text-[#4B5563] after:scale-x-0 hover:text-[#111827] hover:after:scale-x-100",
                    FOCUS_RING_CLASS
                  )}
                >
                  {item.label}
                </a>
              );
            })}

            {SHOW_PRIVACY_LINK && (
              <Link
                href="/privacy"
                className={cn(
                  "relative rounded-sm py-1 text-sm font-medium text-[#4B5563] transition-colors duration-150",
                  "after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:origin-left after:scale-x-0 after:rounded-full after:bg-[#111827] after:transition-transform after:duration-150 hover:text-[#111827] hover:after:scale-x-100",
                  FOCUS_RING_CLASS
                )}
              >
                Privacy
              </Link>
            )}
          </nav>

          {isLoaded && isSignedIn ? (
            <div className="flex items-center gap-3">
              <Link
                href="/board"
                className={cn(
                  "inline-flex h-10 items-center justify-center rounded-full border border-[#D1D5DB] bg-white/85 px-5 text-sm font-medium text-[#111827] shadow-2xs transition-colors duration-300 ease-out hover:border-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white",
                  FOCUS_RING_CLASS
                )}
              >
                Open board
              </Link>
              <div className="hidden md:flex md:items-center">
                <ClerkUserButton size="header" />
              </div>
            </div>
          ) : (
            <Link
              href="/sign-in"
              className={cn(
                "inline-flex h-10 items-center justify-center rounded-full border border-[#D1D5DB] bg-white/85 px-5 text-sm font-medium text-[#111827] shadow-2xs transition-colors duration-300 ease-out hover:border-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white",
                FOCUS_RING_CLASS
              )}
            >
              Sign in
            </Link>
          )}

          {/* Mobile menu trigger (< 768px) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E5E7EB] bg-white/85 text-[#111827] transition-colors hover:bg-white md:hidden",
              FOCUS_RING_CLASS
            )}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile Navigation Sheet */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent aria-label="Mobile navigation">
          <SheetHeader>
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>

          <nav
            aria-label="Mobile navigation links"
            className="mt-6 flex flex-col gap-1"
          >
            {NAV_SECTIONS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    scrollToSection(item.id);
                  }}
                  className={cn(
                    "flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-[#FAF7F0] font-semibold text-[#111827]"
                      : "text-[#4B5563] hover:bg-[#FAF7F0] hover:text-[#111827]",
                    FOCUS_RING_CLASS
                  )}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]"
                    />
                  )}
                </a>
              );
            })}

            {SHOW_PRIVACY_LINK && (
              <Link
                href="/privacy"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium text-[#4B5563] transition-colors hover:bg-[#FAF7F0] hover:text-[#111827]",
                  FOCUS_RING_CLASS
                )}
              >
                Privacy
              </Link>
            )}
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}
