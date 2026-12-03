"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { SignInDisabledDialog } from "@/components/landing/sign-in-disabled-dialog";
import { SIGN_IN_ENABLED } from "@/lib/auth-flags";

const AUTHOR_NAME = "Sayan";
const PORTFOLIO_URL = "https://syanx24.github.io/my-portfolio/";
const GITHUB_URL = "https://github.com/Syanx24";
const DISCLAIMER_TEXT =
  "Not affiliated with Google. Gmail is a trademark of Google LLC.";

const FOCUS_RING_CLASS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8F5EE]";

export function LandingFooter() {
  const [signInDialogOpen, setSignInDialogOpen] = useState(false);

  return (
    <footer className="w-full border-t border-[#EFECE3] bg-[#F8F5EE] py-4">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-10">
        <div className="flex flex-col items-center gap-2.5 text-xs font-medium text-[#4B5563] md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-y-2.5 lg:flex-nowrap lg:gap-4">
          {/* Mobile Row 2 (Built with + GitHub + © 2026 Job Board on one centered line); dissolves on md+ */}
          <div className="mobile-footer-row2 order-2 flex w-full flex-nowrap items-center justify-center gap-2 whitespace-nowrap md:contents">
            {/* Left on desktop */}
            <div className="flex shrink-0 items-center justify-center gap-1.5 md:order-1 md:gap-2.5">
              <p className="flex items-center gap-1">
                <span>Built with</span>
                <Heart
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500"
                />
                <span className="sr-only">love</span>
                <span>by</span>
                <a
                  href={PORTFOLIO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex min-h-11 items-center rounded-sm font-semibold text-[#374151] underline-offset-4 transition-colors hover:text-[#111827] hover:underline max-md:-my-3 md:min-h-0 ${FOCUS_RING_CLASS}`}
                >
                  {AUTHOR_NAME}
                </a>
              </p>

              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${AUTHOR_NAME} on GitHub`}
                className={`inline-flex h-11 w-9 items-center justify-center rounded-full text-[#6B7280] transition-colors hover:text-[#111827] max-md:-my-3 md:h-8 md:w-8 ${FOCUS_RING_CLASS}`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-[18px] w-[18px]"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
                  />
                </svg>
              </a>
            </div>

            {/* Copyright: rightmost on desktop */}
            <span className="shrink-0 text-[#4B5563] md:order-3 md:ml-6 lg:order-4 lg:ml-2">
              © 2026 <span className="font-semibold text-[#111827]">Job</span>{" "}
              <span className="font-semibold text-[#1A2BFF]">Board</span>
            </span>
          </div>

          {/* Center on desktop, third row on mobile */}
          <p className="order-4 text-center font-normal text-[#4B5563] md:order-4 md:basis-full lg:order-2 lg:mx-auto lg:basis-auto">
            {DISCLAIMER_TEXT}
          </p>

          {/* Right on desktop, first row on mobile */}
          <div className="order-1 flex shrink-0 flex-nowrap items-center justify-center gap-x-5 whitespace-nowrap md:order-2 md:ml-auto md:flex-wrap md:gap-x-6 md:gap-y-1 lg:order-3 lg:ml-0">
            <a
              href="#how-it-works"
              className={`inline-flex min-h-11 items-center rounded-sm text-[#4B5563] transition-colors hover:text-[#111827] max-md:-my-3 md:min-h-0 ${FOCUS_RING_CLASS}`}
            >
              How it works
            </a>
            {SIGN_IN_ENABLED ? (
              <Link
                href="/board"
                className={`inline-flex min-h-11 items-center rounded-sm text-[#4B5563] transition-colors hover:text-[#111827] max-md:-my-3 md:min-h-0 ${FOCUS_RING_CLASS}`}
              >
                Board
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setSignInDialogOpen(true)}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-sm text-[#4B5563] transition-colors hover:text-[#111827] max-md:-my-3 md:min-h-0 ${FOCUS_RING_CLASS}`}
              >
                Board
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 shadow-[0_0_10px_rgba(16,185,129,0.22)]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.9)]"
              />
              <span>Private beta</span>
            </span>
          </div>
        </div>
      </div>
      <SignInDisabledDialog
        open={signInDialogOpen}
        onOpenChange={setSignInDialogOpen}
      />
    </footer>
  );
}
