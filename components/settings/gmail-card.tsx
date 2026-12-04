"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { Check, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { GMAIL_READONLY_SCOPE } from "@/lib/gmail/constants";
import { STATUS_LABELS } from "@/lib/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tooltip } from "@/components/ui/tooltip";
import type { SettingsToast } from "@/components/settings/delete-dialog";
import { LockedInboxRow } from "@/components/settings/locked-inbox-row";

const GOOGLE_PERMISSIONS_URL = "https://myaccount.google.com/permissions";

const GMAIL_CARD_TITLE = "Gmail Integration";
const CONNECTED_BADGE_LABEL = "Connected";
const RECONNECT_NEEDED_BADGE_LABEL = "Reconnect needed";
const NOT_CONNECTED_BADGE_LABEL = "Not connected";
const CONNECTED_AS_PREFIX = "Connected as";

const SYNC_NOW_LABEL = "Sync now";
const SYNCING_LABEL = "Syncing...";
const RECONNECT_LABEL = "Reconnect Gmail";
const DISCONNECT_LABEL = "Disconnect Gmail";
const NOT_SYNCED_YET_LABEL = "Not synced yet";

const PAUSED_RECONNECT_REASON =
  "Syncing is paused because Gmail access needs to be reconnected.";
const PAUSED_NOT_CONNECTED_REASON =
  "Syncing is paused until Gmail read-only access is connected.";

const SYNC_SUCCESS_TOAST = "Gmail sync completed.";
const DISCONNECT_SUCCESS_TOAST =
  "Gmail disconnected. Automatic syncing is paused.";

const PRIVACY_CHECKLIST = [
  "Read-only access: Job Board cannot send, edit or delete your email.",
  "Stores extracted details (company, role, stage), email sender/subject metadata, and a short snippet (200 characters max), never full email bodies.",
  "You can disconnect and delete everything anytime.",
] as const;

const GOOGLE_PERMISSIONS_LABEL = "Manage access in your Google Account";

const RELATIVE_TIME_UNITS: Array<{
  unit: Intl.RelativeTimeFormatUnit;
  seconds: number;
}> = [
    { unit: "year", seconds: 60 * 60 * 24 * 365 },
    { unit: "month", seconds: 60 * 60 * 24 * 30 },
    { unit: "day", seconds: 60 * 60 * 24 },
    { unit: "hour", seconds: 60 * 60 },
    { unit: "minute", seconds: 60 },
  ];

function formatRelativeSynced(isoDate: string | null): string {
  if (!isoDate) return NOT_SYNCED_YET_LABEL;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return NOT_SYNCED_YET_LABEL;

  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (Math.abs(diffSeconds) < 60) {
    return "Synced just now";
  }

  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const { unit, seconds } of RELATIVE_TIME_UNITS) {
    if (Math.abs(diffSeconds) >= seconds) {
      const count = Math.trunc(diffSeconds / seconds);
      return `Synced ${rtf.format(count, unit)}`;
    }
  }

  return "Synced just now";
}

interface SyncStatusResponse {
  gmailConnected: boolean;
  lastSyncedAt: string | null;
  syncInProgress: boolean;
  jobState: string | null;
  failedReason: string | null;
}

interface GmailCardProps {
  initialGmailConnected: boolean;
  initialLastSyncedAt: string | null;
  hasPreviouslyConnected: boolean;
  linkedGoogleEmail: string | null;
  processedCount: number;
  needsReviewCount: number;
  onToast: (toast: SettingsToast) => void;
}

export function GmailCard({
  initialGmailConnected,
  initialLastSyncedAt,
  hasPreviouslyConnected,
  linkedGoogleEmail,
  processedCount,
  needsReviewCount,
  onToast,
}: GmailCardProps) {
  const router = useRouter();
  const { user } = useUser();

  const [gmailConnected, setGmailConnected] = useState(initialGmailConnected);
  const [everConnected, setEverConnected] = useState(hasPreviouslyConnected);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    initialLastSyncedAt
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUpdatingConnection, setIsUpdatingConnection] = useState(false);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  const stopPolling = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  const handleSyncNow = async () => {
    if (isSyncing || isUpdatingConnection) return;
    setIsSyncing(true);

    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        queued?: boolean;
      } | null;

      if (!res.ok) {
        setIsSyncing(false);
        onToast({
          type: "error",
          message: data?.error ?? "Unable to start Gmail sync.",
        });
        return;
      }

      stopPolling();
      const pollStatus = async () => {
        try {
          const statusRes = await fetch("/api/sync/status", {
            cache: "no-store",
          });
          if (!statusRes.ok) return;
          const statusData = (await statusRes.json()) as SyncStatusResponse;
          setGmailConnected(statusData.gmailConnected);
          if (statusData.lastSyncedAt) {
            setLastSyncedAt(statusData.lastSyncedAt);
            setEverConnected(true);
          }

          if (!statusData.syncInProgress) {
            stopPolling();
            setIsSyncing(false);
            router.refresh();
            if (statusData.jobState === "failed") {
              onToast({
                type: "error",
                message:
                  statusData.failedReason ??
                  "Sync failed. Check your Gmail connection.",
              });
            } else {
              onToast({ type: "success", message: SYNC_SUCCESS_TOAST });
            }
          }
        } catch {
          // Transient polling error; retry on next tick
        }
      };

      pollIntervalRef.current = setInterval(() => void pollStatus(), 2000);
    } catch {
      setIsSyncing(false);
      onToast({
        type: "error",
        message: "Network error while starting sync.",
      });
    }
  };

  const handleReconnectGmail = async () => {
    if (isUpdatingConnection || isSyncing) return;
    setIsUpdatingConnection(true);

    try {
      const res = await fetch("/api/account/gmail", { method: "POST" });
      const data = (await res.json().catch(() => null)) as {
        gmailConnected?: boolean;
        needsReauth?: boolean;
        error?: string;
      } | null;

      if (res.ok && data?.gmailConnected) {
        setGmailConnected(true);
        setEverConnected(true);
        return;
      }

      if (data?.needsReauth && user) {
        const googleAccount = user.externalAccounts.find(
          (acc) => acc.provider === "google"
        );

        if (googleAccount) {
          const updated = await googleAccount.reauthorize({
            additionalScopes: [GMAIL_READONLY_SCOPE],
            redirectUrl: window.location.href,
          });
          const redirectTo =
            updated.verification?.externalVerificationRedirectURL?.toString();
          if (redirectTo) {
            window.location.href = redirectTo;
            return;
          }
        } else {
          const created = await user.createExternalAccount({
            strategy: "oauth_google",
            additionalScopes: [GMAIL_READONLY_SCOPE],
            redirectUrl: window.location.href,
          });
          const redirectTo =
            created.verification?.externalVerificationRedirectURL?.toString();
          if (redirectTo) {
            window.location.href = redirectTo;
            return;
          }
        }
      }

      onToast({
        type: "error",
        message:
          data?.error ??
          "Could not reconnect Gmail read-only access. Check your Clerk Google OAuth settings.",
      });
    } catch (err) {
      onToast({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to reconnect Gmail.",
      });
    } finally {
      setIsUpdatingConnection(false);
    }
  };

  const handleDisconnectGmail = async () => {
    if (isUpdatingConnection || isSyncing) return;
    setIsUpdatingConnection(true);

    try {
      const res = await fetch("/api/account/gmail", { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Failed to disconnect Gmail.");
      }
      setGmailConnected(false);
      onToast({ type: "success", message: DISCONNECT_SUCCESS_TOAST });
    } catch (err) {
      onToast({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to disconnect Gmail.",
      });
    } finally {
      setIsUpdatingConnection(false);
    }
  };

  const disconnectedBadgeText = everConnected
    ? RECONNECT_NEEDED_BADGE_LABEL
    : NOT_CONNECTED_BADGE_LABEL;

  const pausedMessage = everConnected
    ? PAUSED_RECONNECT_REASON
    : PAUSED_NOT_CONNECTED_REASON;

  const relativeSyncedLabel = formatRelativeSynced(lastSyncedAt);
  const exactSyncedDateTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString()
    : null;

  return (
    <Card className="border-[#EFECE3] bg-white shadow-2xs">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base text-[#111827]">
              {GMAIL_CARD_TITLE}
            </CardTitle>
            {gmailConnected && linkedGoogleEmail && (
              <p className="text-xs text-[#4B5563]">
                {CONNECTED_AS_PREFIX}{" "}
                <span className="font-medium text-[#111827]">
                  {linkedGoogleEmail}
                </span>
              </p>
            )}
          </div>

          {gmailConnected ? (
            <Badge className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-800">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-emerald-600"
              />
              <span>{CONNECTED_BADGE_LABEL}</span>
            </Badge>
          ) : (
            <Badge className="gap-1.5 border-amber-200 bg-amber-50 text-amber-800">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-amber-600"
              />
              <span>{disconnectedBadgeText}</span>
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5 max-md:space-y-4">
        {/* Sync timestamp + stats */}
        <div className="space-y-1 max-md:space-y-2">
          <div suppressHydrationWarning className="text-xs text-[#4B5563]">
            {exactSyncedDateTime ? (
              <Tooltip content={exactSyncedDateTime}>
                <button
                  type="button"
                  className="cursor-help rounded-sm underline decoration-[#9CA3AF] decoration-dotted underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                >
                  {relativeSyncedLabel}
                </button>
              </Tooltip>
            ) : (
              <span>{relativeSyncedLabel}</span>
            )}
          </div>

          {processedCount > 0 && (
            <p className="text-xs text-[#4B5563]">
              <span className="max-md:font-semibold max-md:text-[#111827]">
                {processedCount}
              </span>{" "}
              {processedCount === 1 ? "email" : "emails"} processed,{" "}
              <span className="max-md:font-semibold max-md:text-[#111827]">
                {needsReviewCount}
              </span>{" "}
              waiting in {STATUS_LABELS.needs_review}
            </p>
          )}
        </div>

        {/* State-aware action buttons */}
        {gmailConnected ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3 max-md:flex-col max-md:items-stretch max-md:gap-2">
              <Button
                onClick={() => void handleSyncNow()}
                disabled={isSyncing || isUpdatingConnection}
                className="h-10 min-w-[126px] bg-[#111827] px-4 text-white hover:bg-[#1F2937] focus-visible:outline-[#1D4ED8] max-md:h-11 max-md:w-full max-md:min-w-0"
              >
                {isSyncing ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    />
                    <span>{SYNCING_LABEL}</span>
                  </>
                ) : (
                  <>
                    <RefreshCw aria-hidden="true" className="h-4 w-4" />
                    <span>{SYNC_NOW_LABEL}</span>
                  </>
                )}
              </Button>

              <div className="max-md:grid max-md:w-full max-md:grid-cols-2 max-md:gap-3 md:contents">
                <Button
                  variant="ghost"
                  onClick={() => void handleReconnectGmail()}
                  disabled={isUpdatingConnection || isSyncing}
                  className="h-10 px-4 text-[#4B5563] hover:bg-[#F8F5EE] hover:text-[#111827] focus-visible:outline-[#1D4ED8] max-md:h-10 max-md:w-full max-md:border max-md:border-[#E5E7EB] max-md:bg-white max-md:px-3"
                >
                  {RECONNECT_LABEL}
                </Button>

                <Button
                  variant="outline"
                  onClick={() => void handleDisconnectGmail()}
                  disabled={isUpdatingConnection || isSyncing}
                  className="ml-auto h-10 border-[#E5E7EB] bg-white px-4 text-[#111827] hover:bg-[#FAF7F0] focus-visible:outline-[#1D4ED8] max-md:ml-0 max-md:h-10 max-md:w-full max-md:border-red-300 max-md:bg-transparent max-md:px-3 max-md:text-red-600 max-md:hover:bg-red-50"
                >
                  {DISCONNECT_LABEL}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void handleReconnectGmail()}
                disabled={isUpdatingConnection}
                className="h-10 rounded-full bg-[#1D4ED8] px-5 text-white hover:bg-[#1E40AF] focus-visible:outline-[#1D4ED8]"
              >
                {isUpdatingConnection && (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                  />
                )}
                <span>{RECONNECT_LABEL}</span>
              </Button>
            </div>
            <p className="text-xs text-[#4B5563]">{pausedMessage}</p>
          </div>
        )}

        <LockedInboxRow />

        {/* Privacy trust block */}
        <div className="space-y-2.5 border-t border-[#EFECE3] pt-4">
          <ul className="space-y-1.5">
            {PRIVACY_CHECKLIST.map((line) => (
              <li
                key={line}
                className="flex items-start gap-2 text-xs leading-relaxed text-[#4B5563]"
              >
                <Check
                  aria-hidden="true"
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700"
                />
                <span>{line}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="font-mono text-xs text-[#4B5563]">
              Scope: <code>gmail.readonly</code>
            </p>
            <a
              href={GOOGLE_PERMISSIONS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-[#1D4ED8] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <span>{GOOGLE_PERMISSIONS_LABEL}</span>
              <ExternalLink aria-hidden="true" className="h-3 w-3" />
            </a>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
