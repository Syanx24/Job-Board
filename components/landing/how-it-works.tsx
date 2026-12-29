import { ArrowDown, ArrowRight, Check, CheckCheck, ChevronDown, Inbox, LockKeyhole, Mail, ScanText, SquareKanban } from "lucide-react";
import { Reveal } from "./reveal";

const steps = [
  { title: "Connect Gmail", icon: LockKeyhole, description: "Sign in with Google. Access is read-only, and Job Board never stores full emails." },
  { title: "AI reads job emails", icon: ScanText, description: "Choose your date range and sync up to 50 emails. AI pulls out the company, role and status." },
  { title: "Board updates itself", icon: SquareKanban, description: "Cards move forward automatically, from Applied to Offer. Uncertain updates go to Confirm Stage for a quick check." },
];

function StepPreview({ index }: { index: number }) {
  return (
    <div className="step-window">
      <div className="step-example">
        {index === 0 ? (
          <>
            <div className="step-graphic"><Mail/><span/><LockKeyhole/></div>
            <strong>Gmail</strong>
            <span><Check size={16}/> Read-only access</span>
          </>
        ) : index === 1 ? (
          <>
            <strong><Inbox size={20}/>Interview invitation</strong>
            <p>We’d like to schedule an <mark>interview</mark> for the <mark>Backend Intern</mark> role at <mark>Meta</mark>.</p>
            <i className="scan-line"/>
          </>
        ) : (
          <>
            <div className="step-graphic"><SquareKanban/><ArrowDown/><CheckCheck/></div>
            <strong>Meta · Backend Intern</strong>
            <span>Applied <ArrowRight size={16}/> Interview</span>
          </>
        )}
      </div>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section className="steps section-space" id="how-it-works">
      <div className="wrap">
        <h2>From inbox to board in three steps.</h2>
        <div className="step-list">
          {steps.map(({ title, description, icon: Icon }, i) => (
            <Reveal key={title} delay={i * .08} className="step">
              <details name="steps">
                <summary>
                  <span className="step-heading">
                    <Icon aria-hidden="true" />
                    <span aria-hidden="true">0{i + 1}</span>
                  </span>
                  <strong>{title}<ChevronDown size={18} aria-hidden="true" /></strong>
                  <span>{description}</span>
                </summary>
                <StepPreview index={i} />
              </details>
              {i < steps.length - 1 && <ArrowRight className="step-arrow" aria-hidden="true" />}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
