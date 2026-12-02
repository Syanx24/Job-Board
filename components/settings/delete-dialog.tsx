"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";

const DELETE_DIALOG_TITLE = "Delete all your data?";
const DELETE_DIALOG_INTRO =
  "This permanently deletes the following data from Job Board:";
const DELETED_ITEMS = [
  "Tracked applications on your board",
  "Application status history",
  "Manual stage corrections",
  "Processed email records",
  "Your Job Board account record",
] as const;
const DELETE_SESSION_NOTE =
  "You will be signed out and returned to the home page. Your Clerk login profile itself is not deleted.";
const DELETE_CONFIRM_WORD = "DELETE";
const DELETE_INPUT_LABEL = "Type DELETE to confirm";
const DELETE_CANCEL_LABEL = "Cancel";
const DELETE_CONFIRM_LABEL = "Delete everything";
const DELETE_PROGRESS_LABEL = "Deleting...";
const DELETE_SUCCESS_TOAST = "Your data was deleted";
const DELETE_ERROR_FALLBACK = "Failed to delete account data";

export interface SettingsToast {
  type: "success" | "error";
  message: string;
}

interface DeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToast: (toast: SettingsToast) => void;
}

export function DeleteDialog({
  open,
  onOpenChange,
  onToast,
}: DeleteDialogProps) {
  const { signOut } = useClerk();
  const [confirmText, setConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const isConfirmed = confirmText.trim() === DELETE_CONFIRM_WORD;

  const handleOpenChange = (nextOpen: boolean) => {
    if (isDeleting) return;
    if (!nextOpen) {
      setConfirmText("");
    }
    onOpenChange(nextOpen);
  };

  const handleDeleteAllData = async () => {
    if (!isConfirmed || isDeleting) return;
    setIsDeleting(true);

    try {
      const res = await fetch("/api/account/delete", { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? DELETE_ERROR_FALLBACK);
      }

      onToast({ type: "success", message: DELETE_SUCCESS_TOAST });
      await signOut({ redirectUrl: "/" });
    } catch (err) {
      onToast({
        type: "error",
        message: err instanceof Error ? err.message : DELETE_ERROR_FALLBACK,
      });
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={handleOpenChange}
      closeDisabled={isDeleting}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{DELETE_DIALOG_TITLE}</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2.5 text-[#4B5563]">
            <p>{DELETE_DIALOG_INTRO}</p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-[#374151]">
              {DELETED_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-xs text-[#4B5563]">{DELETE_SESSION_NOTE}</p>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="mt-4 space-y-1.5">
          <label
            htmlFor="delete-confirm-input"
            className="block text-xs font-medium text-[#111827]"
          >
            {DELETE_INPUT_LABEL}
          </label>
          <Input
            id="delete-confirm-input"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={DELETE_CONFIRM_WORD}
            disabled={isDeleting}
            autoComplete="off"
          />
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>
            {DELETE_CANCEL_LABEL}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => void handleDeleteAllData()}
            disabled={!isConfirmed || isDeleting}
            className="bg-[#BE123C] text-white hover:bg-[#9F1239]"
          >
            {isDeleting ? (
              <>
                <Loader2
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin motion-reduce:animate-none"
                />
                <span>{DELETE_PROGRESS_LABEL}</span>
              </>
            ) : (
              DELETE_CONFIRM_LABEL
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
