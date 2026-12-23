"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, GraduationCap, Mail, UserRound, Database } from "lucide-react";
import { AccountCard } from "@/components/settings/account-card";
import { DangerZone } from "@/components/settings/danger-zone";
import type { SettingsToast } from "@/components/settings/delete-dialog";
import { GmailCard } from "@/components/settings/gmail-card";
import { StudentCard } from "@/components/settings/student-card";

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
    <div className="settings-screen">
      <div className="settings-heading">
        <h1>{SETTINGS_TITLE}</h1>
        <p>{SETTINGS_SUBTITLE}</p>
        <nav aria-label="Settings sections">
          <a href="#profile"><UserRound size={17}/>Account</a>
          <a href="#gmail"><Mail size={17}/>Gmail</a>
          <a href="#student"><GraduationCap size={17}/>Student mode</a>
          <a href="#data"><Database size={17}/>Data</a>
        </nav>
      </div>

      <div aria-live="polite" className="settings-toast empty:hidden">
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

      <div className="settings-cards">
        <section id="profile">
          <AccountCard name={accountName} primaryEmail={primaryEmail} />
        </section>
        <section id="gmail">
          <GmailCard
            initialGmailConnected={initialGmailConnected}
            initialLastSyncedAt={initialLastSyncedAt}
            hasPreviouslyConnected={hasPreviouslyConnected}
            linkedGoogleEmail={linkedGoogleEmail}
            processedCount={processedCount}
            needsReviewCount={needsReviewCount}
            onToast={setToast}
          />
        </section>
        <section id="student">
          <StudentCard initialIsStudent={initialIsStudent} onToast={setToast} />
        </section>
        <section id="data">
          <DangerZone onToast={setToast} />
        </section>
        <div className="flex gap-6 text-sm text-[var(--muted)]">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </div>
      </div>
    </div>
  );
}
