"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";

const ROW_LABEL = "Add another Gmail account";
const COMING_SOON_BADGE = "Coming soon";
const ROW_DESCRIPTION =
  "Track applications from several inboxes on one board.";

const DIALOG_TITLE = "Multiple inboxes are coming soon";
const DIALOG_BODY =
  "Soon you will be able to connect more than one Gmail account and see all your applications on a single board. This is not available yet.";
const DIALOG_CONFIRM_LABEL = "Got it";

export function LockedInboxRow() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="border-t border-[#EFECE3] pt-4">
        <button
          type="button"
          aria-disabled="true"
          onClick={() => setOpen(true)}
          className="w-full cursor-pointer rounded-xl border border-dashed border-[#D1D5DB] bg-[#FDFBF7]/75 px-4 py-3 text-left transition-colors hover:border-[#9CA3AF] hover:bg-[#F8F5EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-white max-md:border-[#E5E7EB] max-md:bg-[#FDFBF7]/40"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Lock
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[#4B5563] max-md:hidden"
            />
            <span className="text-sm font-medium text-[#374151] max-md:text-[#6B7280]">
              {ROW_LABEL}
            </span>
            <Badge className="ml-auto border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563] max-md:border-[#EFECE3] max-md:bg-[#F9FAFB] max-md:text-[#6B7280]">
              {COMING_SOON_BADGE}
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#4B5563] max-md:text-[#6B7280]">
            {ROW_DESCRIPTION}
          </p>
        </button>
      </div>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{DIALOG_TITLE}</AlertDialogTitle>
            <AlertDialogDescription className="text-[#4B5563]">
              {DIALOG_BODY}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#111827] bg-[#111827] text-white hover:bg-[#1F2937] hover:text-white focus-visible:outline-[#1D4ED8]">
              {DIALOG_CONFIRM_LABEL}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
