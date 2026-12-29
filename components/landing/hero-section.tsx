import { ChevronDown, Play, ShieldCheck } from "lucide-react";
import { ConnectGmail } from "./connect-gmail";
import { MailModel } from "./mail-model";

export function HeroSection() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <svg className="hero-ribbon" viewBox="0 0 1440 560" fill="none" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-50 492C270 492 365 128 682 225S1210 425 1490 152" stroke="#c3cdfc" strokeWidth="48" />
        <path d="M-50 492C270 492 365 128 682 225S1210 425 1490 152" stroke="#fecdd3" strokeWidth="52" strokeDasharray="12 18" opacity=".55" />
      </svg>
      <div className="hero-copy wrap">
        <MailModel />
        <h1 id="hero-title"><span>Never lose a</span> <em>recruiter email</em> again</h1>
        <p className="lead">AI reads your Gmail and updates your board for you.</p>
        <div className="hero-actions">
          <ConnectGmail />
          <a className="action secondary" href="#preview"><Play size={15} fill="currentColor" />Try the demo</a>
        </div>
        <p className="trust"><ShieldCheck size={16} />Read-only access. Disconnect and delete your data anytime.</p>
      </div>
      <a className="hero-down" href="#how-it-works" aria-label="Scroll to how it works"><ChevronDown size={18} /></a>
    </section>
  );
}
