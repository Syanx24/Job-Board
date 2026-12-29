import Link from "next/link";
import { ArrowUpRight, Heart } from "lucide-react";
import { BrandLogo } from "../brand-logo";
import { AccessLink } from "./access-link";

export function LandingFooter() {
  return (
    <footer className="page-footer wrap">
      <div>
        <BrandLogo/>
        <nav aria-label="Footer">
          <Link href="/#how-it-works">How it works</Link>
          <AccessLink href="/board">Board</AccessLink>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="https://github.com/Syanx24" target="_blank" rel="noopener noreferrer">GitHub <ArrowUpRight size={14}/></a>
        </nav>
      </div>
      <div>
        <span>© 2026 Job Board <span className="beta-badge">Private beta</span></span>
        <span>Not affiliated with Google. Gmail is a trademark of Google LLC.</span>
        <a href="https://syanx24.github.io/my-portfolio/" target="_blank" rel="noopener noreferrer">
          Built with <Heart aria-label="love" size={14} fill="#F43F5E" color="#F43F5E"/> by Sayan
        </a>
      </div>
    </footer>
  );
}
