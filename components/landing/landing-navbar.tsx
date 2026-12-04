"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { BrandIcon } from "@/components/brand-logo";
import { ClerkUserButton } from "@/components/clerk-user-button";
import { SignInDisabledDialog } from "@/components/landing/sign-in-disabled-dialog";
import { SIGN_IN_ENABLED } from "@/lib/auth-flags";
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
  const [atBottom, setAtBottom] = useState(false);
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

    const updateBottom = () => {
      const isBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 24;
      setAtBottom((prev) => (prev === isBottom ? prev : isBottom));
    };

    updateBottom();
    window.addEventListener("scroll", updateBottom, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateBottom);
    };
  }, [sectionIds]);

  if (isAtTop) return null;
  if (atBottom && sectionIds.includes(SECTION_IDS.faqs)) {
    return SECTION_IDS.faqs;
  }
  return intersectingId;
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
  SECTION_IDS.faqs,
];

const MOBILE_MENU_ANIMATION_MS = 230;
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function LandingNavbar() {
  const { isLoaded, isSignedIn } = useAuth();
  const scrolled = useNavScrolled(SCROLL_THRESHOLD_PX);
  const activeSection = useActiveSection(SECTION_ID_LIST, !scrolled);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [signInDialogOpen, setSignInDialogOpen] = useState(false);

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuPanelRef = useRef<HTMLDivElement | null>(null);
  const navItemRefs = useRef<Partial<Record<SectionId, HTMLAnchorElement | null>>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    visible: boolean;
  }>({ left: 0, width: 0, visible: false });
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      if (!activeSection) {
        setIndicator((prev) =>
          prev.visible ? { ...prev, visible: false } : prev
        );
        return;
      }
      const el = navItemRefs.current[activeSection];
      if (!el) return;
      setIndicator({
        left: el.offsetLeft,
        width: el.offsetWidth,
        visible: true,
      });
    });

    const handleResize = () => {
      if (!activeSection) return;
      const el = navItemRefs.current[activeSection];
      if (!el) return;
      setIndicator({
        left: el.offsetLeft,
        width: el.offsetWidth,
        visible: true,
      });
    };

    window.addEventListener("resize", handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
    };
  }, [activeSection]);

  const menuRendered = mobileMenuOpen || isClosing;

  const setMobileMenu = useCallback((nextOpen: boolean) => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (nextOpen) {
      setIsClosing(false);
      setMobileMenuOpen(true);

      if (reducedMotion) {
        setMenuVisible(true);
        return;
      }

      setMenuVisible(false);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          setMenuVisible(true);
        });
      });
      return;
    }

    setMobileMenuOpen(false);
    setMenuVisible(false);
    menuButtonRef.current?.focus({ preventScroll: true });

    if (reducedMotion) {
      setIsClosing(false);
      return;
    }

    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setIsClosing(false);
    }, MOBILE_MENU_ANIMATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        clearTimeout(closeTimerRef.current);
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const panelEl = menuPanelRef.current;
    if (!panelEl) return;

    const initialFocusables = Array.from(
      panelEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    );
    initialFocusables[0]?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileMenu(false);
        return;
      }

      if (event.key !== "Tab") return;

      const panelFocusables = Array.from(
        panelEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      const focusables = [
        ...(menuButtonRef.current ? [menuButtonRef.current] : []),
        ...panelFocusables,
      ];
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !focusables.includes(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !focusables.includes(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen, setMobileMenu]);

  return (
    <header className="fixed top-0 right-0 left-0 z-50 h-16">
      {/* Opacity-only backdrop fade on scroll (or while mobile menu is open) */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-20 border-b border-[#E5E7EB]/80 bg-[#FDFBF7]/90 backdrop-blur-md transition-opacity duration-200 ease-out motion-reduce:duration-0",
          scrolled || menuVisible ? "opacity-100" : "opacity-0"
        )}
      />

      <div className="relative z-30 mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-10">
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
            className="relative hidden items-center gap-7 md:flex"
          >
            {NAV_SECTIONS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  ref={(el) => {
                    navItemRefs.current[item.id] = el;
                  }}
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className={cn(
                    "relative rounded-sm py-1 text-sm font-medium transition-colors duration-150",
                    isActive
                      ? "text-[#111827]"
                      : "text-[#4B5563] hover:text-[#111827]",
                    FOCUS_RING_CLASS
                  )}
                >
                  {item.label}
                </a>
              );
            })}

            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${indicator.left}px, 0, 0)`,
                width: `${indicator.width}px`,
              }}
              className={cn(
                "pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-[#111827] transition-[transform,width,opacity] duration-250 ease-out motion-reduce:duration-0",
                indicator.visible ? "opacity-100" : "opacity-0"
              )}
            />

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
          ) : SIGN_IN_ENABLED ? (
            <Link
              href="/sign-in"
              className={cn(
                "inline-flex h-10 items-center justify-center rounded-full border border-[#D1D5DB] bg-white/85 px-5 text-sm font-medium text-[#111827] shadow-2xs transition-colors duration-300 ease-out hover:border-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white",
                FOCUS_RING_CLASS
              )}
            >
              Sign in
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setSignInDialogOpen(true)}
              className={cn(
                "inline-flex h-10 cursor-pointer items-center justify-center rounded-full border border-[#D1D5DB] bg-white/85 px-5 text-sm font-medium text-[#111827] shadow-2xs transition-colors duration-300 ease-out hover:border-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white",
                FOCUS_RING_CLASS
              )}
            >
              Sign in
            </button>
          )}

          {/* Mobile menu trigger (< 768px) — morphs between 3 bars and X */}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileMenu(!mobileMenuOpen)}
            aria-label={
              mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E5E7EB] bg-white/85 text-[#111827] transition-colors hover:bg-white md:hidden",
              FOCUS_RING_CLASS
            )}
          >
            <span
              aria-hidden="true"
              className="relative flex h-4 w-5 items-center justify-center"
            >
              <span
                className={cn(
                  "absolute h-[1.75px] w-4 rounded-full bg-current transition-[transform,opacity] duration-200 ease-out motion-reduce:duration-0",
                  mobileMenuOpen
                    ? "translate-y-0 rotate-45"
                    : "-translate-y-[5px] rotate-0"
                )}
              />
              <span
                className={cn(
                  "absolute h-[1.75px] w-4 rounded-full bg-current transition-[transform,opacity] duration-200 ease-out motion-reduce:duration-0",
                  mobileMenuOpen
                    ? "scale-x-0 opacity-0"
                    : "scale-x-100 opacity-100"
                )}
              />
              <span
                className={cn(
                  "absolute h-[1.75px] w-4 rounded-full bg-current transition-[transform,opacity] duration-200 ease-out motion-reduce:duration-0",
                  mobileMenuOpen
                    ? "translate-y-0 -rotate-45"
                    : "translate-y-[5px] rotate-0"
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Dropdown (< 768px) — fades & slides down from under the nav */}
      {menuRendered && (
        <div
          className={cn(
            "fixed inset-x-0 top-16 bottom-0 z-10 md:hidden",
            !mobileMenuOpen && "pointer-events-none"
          )}
        >
          {/* Light backdrop fade */}
          <div
            aria-hidden="true"
            onClick={() => setMobileMenu(false)}
            className={cn(
              "absolute inset-0 bg-[#111827]/20 backdrop-blur-[2px] transition-opacity duration-[220ms] ease-out motion-reduce:duration-0",
              menuVisible ? "opacity-100" : "opacity-0"
            )}
          />

          {/* Menu panel */}
          <div
            ref={menuPanelRef}
            id="mobile-nav-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className={cn(
              "relative border-b border-[#EFECE3] bg-[#FDFBF7]/98 px-5 pt-2.5 pb-4 shadow-lg backdrop-blur-md transition-[transform,opacity] duration-[220ms] ease-out motion-reduce:duration-0",
              menuVisible
                ? "translate-y-0 opacity-100"
                : "-translate-y-3 opacity-0"
            )}
          >
            <nav
              aria-label="Mobile navigation links"
              className="flex flex-col gap-1"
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
                      setMobileMenu(false);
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
                  onClick={() => setMobileMenu(false)}
                  className={cn(
                    "flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium text-[#4B5563] transition-colors hover:bg-[#FAF7F0] hover:text-[#111827]",
                    FOCUS_RING_CLASS
                  )}
                >
                  Privacy
                </Link>
              )}
            </nav>
          </div>
        </div>
      )}
      <SignInDisabledDialog
        open={signInDialogOpen}
        onOpenChange={setSignInDialogOpen}
      />
    </header>
  );
}
