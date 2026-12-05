"use client";

import { useState } from "react";
import { GraduationCap, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DIALOG_TITLE = "Are you a student looking for campus placements?";
const DIALOG_BODY =
  "Students get a Campus Drives column for emails from their placement cell. You can change this anytime in Settings.";
const YES_BUTTON_LABEL = "Yes, I'm a student";
const NO_BUTTON_LABEL = "No, I'm not";

interface StudentOnboardingDialogProps {
  open: boolean;
  onResolved: (isStudent: boolean) => void;
}

export function StudentOnboardingDialog({
  open,
  onResolved,
}: StudentOnboardingDialogProps) {
  const [isSaving, setIsSaving] = useState(false);

  const submitChoice = async (choice: boolean) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/account/student", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isStudent: choice }),
      });
      if (res.ok) {
        onResolved(choice);
        return;
      }
      onResolved(choice);
    } catch {
      onResolved(choice);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          void submitChoice(false);
        }
      }}
    >
      <DialogContent className="max-w-md border-[#EFECE3] bg-white">
        <DialogHeader>
          <div className="mb-1 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-base font-semibold text-[#111827]">
            {DIALOG_TITLE}
          </DialogTitle>
          <DialogDescription className="text-sm text-[#4B5563]">
            {DIALOG_BODY}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row-reverse sm:justify-start">
          {/* Primary button first in DOM so focus starts on it */}
          <Button
            type="button"
            disabled={isSaving}
            onClick={() => void submitChoice(true)}
            className="h-11 bg-[#111827] px-4 text-white hover:bg-[#1F2937] focus-visible:outline-[#1D4ED8] sm:h-10"
          >
            {isSaving && (
              <Loader2
                aria-hidden="true"
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
              />
            )}
            <span>{YES_BUTTON_LABEL}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={() => void submitChoice(false)}
            className="h-11 border-[#E5E7EB] bg-white px-4 text-[#111827] hover:bg-[#FAF7F0] focus-visible:outline-[#1D4ED8] sm:h-10"
          >
            {NO_BUTTON_LABEL}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
