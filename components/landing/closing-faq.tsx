import { Plus } from "lucide-react";

const questions = [
  ["Is it safe to connect my Gmail?", "Job Board uses read-only access. It can’t send, edit or delete messages. During sync, Google Gemini classifies excerpts. Job Board stores extracted details, sender, subject, message identifiers and a snippet of up to 200 characters. You can disconnect and delete your saved data in Settings."],
  ["Does it work with any email provider?", "Gmail only for now."],
  ["What if the AI gets something wrong?", "Uncertain updates go to Confirm Stage. Drag the card to the right column or use its move button to choose a stage. Your correction is saved. You can move any card at any time."],
];

export function ClosingFaq() {
  return (
    <section className="questions wrap section-space" id="faqs">
      <h2>FAQs</h2>
      <div>
        {questions.map(([question, answer]) => (
          <details key={question} name="faq">
            <summary>{question}<Plus size={21} aria-hidden="true" /></summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
