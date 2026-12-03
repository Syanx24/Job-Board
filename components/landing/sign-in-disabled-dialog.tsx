"use client";

import { SIGN_IN_ENABLED } from "@/lib/auth-flags";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export { SIGN_IN_ENABLED };

const DIALOG_TITLE = "Job Board is invite-only right now";
const DIALOG_BODY =
  "This project runs on free-tier services, and Gmail access is limited to approved test users while Google verifies the app. Sign-in is temporarily disabled for everyone else, and AI syncing can be slow when the API is busy.";
const CLOSE_LABEL = "Close";

export interface SignInDisabledDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SignInDisabledDialog({
  open,
  onOpenChange,
}: SignInDisabledDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{DIALOG_TITLE}</DialogTitle>
          <DialogDescription>{DIALOG_BODY}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose>{CLOSE_LABEL}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
