import { Suspense } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-screen">
      <BrandLogo />
      <Suspense fallback={<p role="status">Loading sign-in…</p>}>{children}</Suspense>
      <nav className="flex gap-7 text-sm text-[var(--muted)]">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
    </main>
  );
}
