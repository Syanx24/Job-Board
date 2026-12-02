"use client";

import { Minus, Plus } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQ_HEADING = "FAQs";

const FAQ_ITEMS = [
  {
    id: "safe-gmail",
    question: "Is it safe to connect my Gmail?",
    answer:
      "Job Board asks for read-only access, so it can never send, edit or delete your email. It saves only the extracted details (company, role, stage) and a short snippet of up to 200 characters, never full emails. You can disconnect and delete all your data anytime from Settings.",
  },
  {
    id: "email-providers",
    question: "Does it work with any email provider?",
    answer: "Gmail only for now.",
  },
  {
    id: "ai-mistakes",
    question: "What if the AI gets something wrong?",
    answer:
      "Emails the AI is not sure about go to the Confirm Stage column instead of being guessed. You drag each card to the right stage, and your correction is saved. You can also drag any card to a different column at any time.",
  },
] as const;

export function ClosingFaq() {
  return (
    <div id="faqs" className="mt-12 w-full max-w-[680px] scroll-mt-20 text-left">
      <h3 className="mb-3 text-left text-xs font-semibold tracking-wider text-[#4B5563]">
        {FAQ_HEADING}
      </h3>

      <Accordion
        type="single"
        collapsible
        defaultValue=""
        className="border-t border-[#E5E0D5]"
      >
        {FAQ_ITEMS.map((item) => (
          <AccordionItem
            key={item.id}
            value={item.id}
            className="border-[#E5E0D5]"
          >
            <AccordionTrigger
              headingLevel="h4"
              className="group rounded-sm text-[15px] font-semibold text-[#111827] hover:text-black focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FDFBF7] sm:text-base"
            >
              <span>{item.question}</span>
              <span
                aria-hidden="true"
                className="shrink-0 text-[#4B5563] transition-colors duration-150 group-hover:text-[#111827]"
              >
                <Plus className="h-4 w-4 group-data-[state=open]:hidden" />
                <Minus className="hidden h-4 w-4 group-data-[state=open]:block" />
              </span>
            </AccordionTrigger>
            <AccordionContent className="pr-8 text-sm leading-relaxed text-[#4B5563]">
              {item.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
