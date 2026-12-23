import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { LandingFooter } from "@/components/landing/landing-footer";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="wrap flex min-h-20 items-center justify-between border-b border-[var(--line)]">
        <BrandLogo />
        <Link href="/" className="inline-flex items-center gap-2 py-3 text-sm font-semibold text-[var(--blue)]">
          <ArrowLeft size={16}/>Back home
        </Link>
      </header>
      <main className="policy wrap">{children}</main>
      <LandingFooter/>
    </>
  );
}
