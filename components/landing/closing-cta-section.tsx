import { ArrowRight, ShieldCheck } from "lucide-react";
import { AccessLink } from "./access-link";

export function ClosingCtaSection() {
  return (
    <section className="closing">
      <div className="wrap section-space">
        <div>
          <h2>Stop chasing emails.<br/>Let your board update itself.</h2>
          <p>Connect once. Every application, tracked automatically.</p>
        </div>
        <div>
          <AccessLink className="action">Connect Gmail <ArrowRight size={19}/></AccessLink>
          <span><ShieldCheck size={16} />Read-only Gmail access.</span>
        </div>
      </div>
    </section>
  );
}
