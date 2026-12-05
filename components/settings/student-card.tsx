"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import type { SettingsToast } from "@/components/settings/delete-dialog";

const STUDENT_CARD_TITLE = "Student mode";
const STUDENT_CARD_DESCRIPTION =
  "Adds a Campus Drives column and looks for placement-cell emails when you sync.";
const STUDENT_SWITCH_LABEL = "I'm a student, show Campus Drives";

interface StudentCardProps {
  initialIsStudent: boolean;
  onToast: (toast: SettingsToast) => void;
}

export function StudentCard({ initialIsStudent, onToast }: StudentCardProps) {
  const [isStudent, setIsStudent] = useState(initialIsStudent);
  const [isSaving, setIsSaving] = useState(false);

  const handleToggle = async (nextValue: boolean) => {
    if (isSaving) return;
    const prevValue = isStudent;
    setIsStudent(nextValue);
    setIsSaving(true);

    try {
      const res = await fetch("/api/account/student", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isStudent: nextValue }),
      });
      const data = (await res.json().catch(() => null)) as {
        isStudent?: boolean;
        error?: string;
      } | null;

      if (!res.ok) {
        throw new Error(data?.error ?? "Failed to update student mode.");
      }

      setIsStudent(data?.isStudent ?? nextValue);
      onToast({
        type: "success",
        message: nextValue
          ? "Student mode enabled. Campus Drives is now shown on your board."
          : "Student mode turned off.",
      });
    } catch (err) {
      setIsStudent(prevValue);
      onToast({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update student mode.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="border-[#EFECE3] bg-white shadow-2xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-base text-[#111827]">
          {STUDENT_CARD_TITLE}
        </CardTitle>
        <CardDescription className="text-[#4B5563]">
          {STUDENT_CARD_DESCRIPTION}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex min-h-[44px] items-center justify-between gap-4">
          <label
            htmlFor="student-mode-switch"
            className="cursor-pointer text-sm font-medium text-[#111827]"
          >
            {STUDENT_SWITCH_LABEL}
          </label>
          <Switch
            id="student-mode-switch"
            checked={isStudent}
            onCheckedChange={(checked) => void handleToggle(checked)}
            disabled={isSaving}
            aria-label={STUDENT_SWITCH_LABEL}
          />
        </div>
      </CardContent>
    </Card>
  );
}
