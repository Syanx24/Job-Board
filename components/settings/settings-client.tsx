"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { AccountCard } from "@/components/settings/account-card";
import { DangerZone } from "@/components/settings/danger-zone";
import type { SettingsToast } from "@/components/settings/delete-dialog";
import { GmailCard } from "@/components/settings/gmail-card";
import { StudentCard } from "@/components/settings/student-card";

const BACK_TO_BOARD_LABEL = "Back to board";
const SETTINGS_TITLE = "Settings";
const SETTINGS_SUBTITLE = "Manage your Gmail connection and your data.";

interface SettingsClientProps {
  accountName: string;
  primaryEmail: string | null;
  linkedGoogleEmail: string | null;
  initialGmailConnected: boolean;
  initialLastSyncedAt: string | null;
  hasPreviouslyConnected: boolean;
  processedCount: number;
  needsReviewCount: number;
  initialIsStudent: boolean;
}

export function SettingsClient({
  accountName,
  primaryEmail,
  linkedGoogleEmail,
  initialGmailConnected,
  initialLastSyncedAt,
  hasPreviouslyConnected,
  processedCount,
  needsReviewCount,
  initialIsStudent,
}: SettingsClientProps) {
  const [toast, setToast] = useState<SettingsToast | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-6">
      <div className="space-y-3 px-3">
        <Link
          href="/board"
          className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-[#4B5563] transition-colors hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FDFBF7]"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{BACK_TO_BOARD_LABEL}</span>
        </Link>

        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            {SETTINGS_TITLE}
          </h1>
          <p className="text-sm text-[#4B5563]">{SETTINGS_SUBTITLE}</p>
        </div>
      </div>

      <div aria-live="polite" className="empty:hidden">
        {toast && (
          <div
            role={toast.type === "error" ? "alert" : "status"}
            className={
              toast.type === "error"
                ? "flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                : "flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
            }
          >
            {toast.type === "error" ? (
              <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        )}
      </div>

      <AccountCard name={accountName} primaryEmail={primaryEmail} />

      <StudentCard initialIsStudent={initialIsStudent} onToast={setToast} />

      <GmailCard
        initialGmailConnected={initialGmailConnected}
        initialLastSyncedAt={initialLastSyncedAt}
        hasPreviouslyConnected={hasPreviouslyConnected}
        linkedGoogleEmail={linkedGoogleEmail}
        processedCount={processedCount}
        needsReviewCount={needsReviewCount}
        onToast={setToast}
      />

      <DangerZone onToast={setToast} />
    </div>
  );
}
