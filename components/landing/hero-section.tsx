import { ArrowRight, Play, ShieldCheck } from "lucide-react";
import { AccessLink } from "./access-link";
import { MailModel } from "./mail-model";

export function HeroSection() {
  return (
    <section className="hero wrap" aria-labelledby="hero-title">
      <div className="hero-copy">
        <h1 id="hero-title">Never lose a<br /><em>recruiter email</em><br />again.</h1>
        <p className="lead">AI reads your Gmail and updates your board for you.</p>
        <div className="hero-actions">
          <AccessLink className="action primary">Connect Gmail <ArrowRight size={19}/></AccessLink>
          <a className="action secondary" href="#preview"><Play size={16} fill="currentColor" />Try the demo</a>
        </div>
        <p className="trust"><ShieldCheck size={17} />Read-only access. Disconnect and delete your data anytime.</p>
      </div>
      <MailModel />
    </section>
  );
}
