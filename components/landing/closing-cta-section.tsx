import { ShieldCheck } from "lucide-react";
import { FooterCtaVisual } from "./footer-cta-visual";
import { ConnectGmail } from "./connect-gmail";

export function ClosingCtaSection() {
  return (
    <section className="closing">
      <div className="wrap section-space">
        <FooterCtaVisual />
        <h2>Stop chasing emails.<br/>Let your board update itself.</h2>
        <p>Connect once. Every application, tracked automatically.</p>
        <ConnectGmail />
        <span className="trust"><ShieldCheck size={16} />Read-only Gmail access.</span>
      </div>
    </section>
  );
}
