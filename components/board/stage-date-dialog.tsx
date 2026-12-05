"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type { ApplicationWithConfidence } from "@/lib/db/queries";
import {
  toDateInputValue,
  toTimeInputValue,
  type DatedStage,
} from "@/lib/stageEventDate";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { StageDatePicker } from "@/components/board/stage-date-picker";
import { StageTimePicker } from "@/components/board/stage-time-picker";

const DIALOG_TITLES: Record<DatedStage, string> = {
  campus_drive: "What is the deadline?",
  assessment: "When is the assessment?",
  interview: "When is the interview?",
};

const DIALOG_SUBTITLE =
  "Optional. Leave time blank if you only know the day.";
const DATE_FIELD_LABEL = "Date";
const TIME_FIELD_LABEL = "Time (optional)";
const SAVE_LABEL = "Save";
const KEEP_DATE_LABEL = "Keep this date";
const SKIP_LABEL = "Skip for now";
const CANCEL_LABEL = "Cancel";
const CLEAR_LABEL = "Clear";
const SAVING_LABEL = "Saving...";
const CLEARING_LABEL = "Clearing...";

export type StageDateDialogMode = "post-drag" | "chip";

interface StageDateDialogProps {
  open: boolean;
  mode: StageDateDialogMode;
  application: ApplicationWithConfidence | null;
  stage: DatedStage | null;
  onClose: () => void;
  onSaved: (updated: ApplicationWithConfidence, message: string) => void;
  onError: (message: string) => void;
}

export function StageDateDialog({
  open,
  mode,
  application,
  stage,
  onClose,
  onSaved,
  onError,
}: StageDateDialogProps) {
  const existingStageDate =
    application && stage ? application.stageDates[stage] ?? null : null;
  const initialDate = toDateInputValue(existingStageDate);
  const initialTime = toTimeInputValue(existingStageDate);

  const [dateValue, setDateValue] = useState(initialDate);
  const [timeValue, setTimeValue] = useState(initialTime);
  const [activePopover, setActivePopover] = useState<"date" | "time" | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const dateTriggerRef = useRef<HTMLButtonElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const frame = requestAnimationFrame(() => {
      dateTriggerRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, application?.id, stage]);

  if (!open || !application || !stage) {
    return null;
  }

  const isBusy = isSaving || isClearing;
  const isUnchangedExisting =
    Boolean(existingStageDate) &&
    dateValue === initialDate &&
    timeValue === initialTime;

  const primaryLabel =
    mode === "post-drag" && isUnchangedExisting
      ? KEEP_DATE_LABEL
      : SAVE_LABEL;

  const handleOpenChange = (nextOpen: boolean) => {
    if (isBusy) return;
    if (!nextOpen) {
      setActivePopover(null);
      onClose();
    }
  };

  const handleSave = async () => {
    if (isBusy) return;

    if (mode === "post-drag" && isUnchangedExisting) {
      onClose();
      return;
    }

    if (!dateValue.trim()) {
      setLocalError("Please choose a date, or skip for now.");
      dateTriggerRef.current?.focus();
      return;
    }

    setIsSaving(true);
    setLocalError(null);
    setActivePopover(null);

    try {
      const res = await fetch(`/api/applications/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage,
          date: dateValue,
          time: timeValue.trim() ? timeValue : null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        application?: ApplicationWithConfidence;
        error?: string;
      } | null;

      if (!res.ok || !data?.application) {
        throw new Error(data?.error ?? "Failed to save date");
      }

      const stageLabel = stage === "assessment" ? "Assessment" : "Interview";
      onSaved(data.application, `${stageLabel} date saved.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save date";
      setLocalError(msg);
      onError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    if (isBusy || !existingStageDate) return;
    setIsClearing(true);
    setLocalError(null);
    setActivePopover(null);

    try {
      const res = await fetch(`/api/applications/${application.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage,
          clear: true,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        application?: ApplicationWithConfidence;
        error?: string;
      } | null;

      if (!res.ok || !data?.application) {
        throw new Error(data?.error ?? "Failed to clear date");
      }

      const stageLabel = stage === "assessment" ? "Assessment" : "Interview";
      onSaved(data.application, `${stageLabel} date cleared.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to clear date";
      setLocalError(msg);
      onError(msg);
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={handleOpenChange}
      closeDisabled={isBusy}
    >
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto pb-6">
        <AlertDialogHeader>
          <AlertDialogTitle>{DIALOG_TITLES[stage]}</AlertDialogTitle>
          <AlertDialogDescription className="text-[#4B5563]">
            {DIALOG_SUBTITLE}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="mt-4 space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="stage-date-input"
                className="block text-xs font-medium text-[#111827]"
              >
                {DATE_FIELD_LABEL}
              </label>
              <StageDatePicker
                id="stage-date-input"
                value={dateValue}
                onChange={(next) => {
                  setDateValue(next);
                  setLocalError(null);
                }}
                open={activePopover === "date"}
                onOpenChange={(nextOpen) =>
                  setActivePopover(nextOpen ? "date" : null)
                }
                disabled={isBusy}
                avoidOverlapRef={footerRef}
                triggerRef={dateTriggerRef}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="stage-time-input"
                className="block text-xs font-medium text-[#111827]"
              >
                {TIME_FIELD_LABEL}
              </label>
              <StageTimePicker
                id="stage-time-input"
                value={timeValue}
                onChange={(next) => {
                  setTimeValue(next);
                  setLocalError(null);
                }}
                open={activePopover === "time"}
                onOpenChange={(nextOpen) =>
                  setActivePopover(nextOpen ? "time" : null)
                }
                disabled={isBusy}
                avoidOverlapRef={footerRef}
              />
            </div>
          </div>

          {localError && (
            <p role="alert" className="text-xs font-medium text-[#BE123C]">
              {localError}
            </p>
          )}

          <div ref={footerRef}>
            <AlertDialogFooter className="mt-6 flex-wrap justify-between gap-2 pt-1">
              <div>
                {existingStageDate && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleClear()}
                    disabled={isBusy}
                    className="text-[#BE123C] hover:bg-rose-50 hover:text-[#9F1239]"
                  >
                    {isClearing ? (
                      <>
                        <Loader2
                          aria-hidden="true"
                          className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                        />
                        <span>{CLEARING_LABEL}</span>
                      </>
                    ) : (
                      CLEAR_LABEL
                    )}
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <AlertDialogCancel disabled={isBusy}>
                  {mode === "post-drag" ? SKIP_LABEL : CANCEL_LABEL}
                </AlertDialogCancel>

                <Button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-full bg-[#111827] text-white hover:bg-[#1F2937]"
                >
                  {isSaving ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin motion-reduce:animate-none"
                      />
                      <span>{SAVING_LABEL}</span>
                    </>
                  ) : (
                    primaryLabel
                  )}
                </Button>
              </div>
            </AlertDialogFooter>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
