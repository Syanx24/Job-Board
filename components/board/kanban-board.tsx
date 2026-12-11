"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns3,
  Inbox,
  Lock,
  RefreshCw,
  Rows3,
} from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ApplicationWithConfidence } from "@/lib/db/queries";
import { type DatedStage } from "@/lib/stageEventDate";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { KanbanCard } from "./kanban-card";
import { KanbanColumn } from "./kanban-column";
import { MoveStageSheet } from "./move-stage-sheet";
import { StudentOnboardingDialog } from "./student-onboarding-dialog";
import {
  StageDateDialog,
  type StageDateDialogMode,
} from "./stage-date-dialog";

interface KanbanBoardProps {
  initialApplications?: ApplicationWithConfidence[];
  initialGmailConnected?: boolean;
  initialLastSyncedAt?: string | null;
  initialIsStudent?: boolean | null;
}

interface SyncStatusResponse {
  gmailConnected: boolean;
  lastSyncedAt: string | null;
  syncInProgress: boolean;
  jobState: string | null;
  failedReason: string | null;
}

const NON_STUDENT_STATUSES: readonly ApplicationStatus[] =
  APPLICATION_STATUSES.filter((status) => status !== "campus_drive");

function formatSyncTime(iso: string | null): string {
  if (!iso) return "Never synced";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return `Last synced ${date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

const LOOKBACK_DAY_OPTIONS = [7, 14, 30, 60, 90, 180, 365] as const;
const UNLOCKED_LOOKBACK_DAYS = new Set<number>([7]);
const MAX_AVAILABLE_EMAILS = 10;
const MAX_EMAILS_CAP = 50;
const MOBILE_VIEW_STORAGE_KEY = "job-board.mobile-view";
const MOBILE_VIEW_CHANGE_EVENT = "job-board-mobile-view-change";

type MobileBoardView = "horizontal" | "vertical";

function getMobileViewSnapshot(): MobileBoardView {
  try {
    const saved = window.localStorage.getItem(MOBILE_VIEW_STORAGE_KEY);
    return saved === "vertical" ? "vertical" : "horizontal";
  } catch {
    return "horizontal";
  }
}

function getMobileViewServerSnapshot(): MobileBoardView {
  return "horizontal";
}

function subscribeMobileView(callback: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MOBILE_VIEW_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(MOBILE_VIEW_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(MOBILE_VIEW_CHANGE_EVENT, callback);
  };
}

export function KanbanBoard({
  initialApplications = [],
  initialGmailConnected = true,
  initialLastSyncedAt = null,
  initialIsStudent = false,
}: KanbanBoardProps) {
  const [applications, setApplications] =
    useState<ApplicationWithConfidence[]>(initialApplications);
  const [gmailConnected, setGmailConnected] = useState(initialGmailConnected);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    initialLastSyncedAt
  );
  const [isStudent, setIsStudent] = useState<boolean | null>(initialIsStudent);
  const [lookbackDays, setLookbackDays] = useState<number>(7);
  const [isRangeOpen, setIsRangeOpen] = useState(false);
  const rangeDropdownRef = useRef<HTMLDivElement | null>(null);
  const [maxEmails, setMaxEmails] = useState<number>(MAX_AVAILABLE_EMAILS);
  const [maxEmailsInput, setMaxEmailsInput] = useState<string>(
    String(MAX_AVAILABLE_EMAILS)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string | null>(null);
  const [viewSwitchTick, setViewSwitchTick] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const mobileView = useSyncExternalStore(
    subscribeMobileView,
    getMobileViewSnapshot,
    getMobileViewServerSnapshot
  );

  const handleMobileViewChange = useCallback((value: string) => {
    const nextView: MobileBoardView =
      value === "vertical" ? "vertical" : "horizontal";
    try {
      window.localStorage.setItem(MOBILE_VIEW_STORAGE_KEY, nextView);
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
    setViewSwitchTick((prev) => prev + 1);
    window.dispatchEvent(new Event(MOBILE_VIEW_CHANGE_EVENT));
  }, []);
  const [dateDialogQueue, setDateDialogQueue] = useState<
    Array<{
      applicationId: string;
      stage: DatedStage;
      mode: StageDateDialogMode;
    }>
  >([]);

  const enqueueDateDialog = useCallback(
    (entry: {
      applicationId: string;
      stage: DatedStage;
      mode: StageDateDialogMode;
    }) => {
      setDateDialogQueue((prev) => {
        const exists = prev.some(
          (item) =>
            item.applicationId === entry.applicationId &&
            item.stage === entry.stage &&
            item.mode === entry.mode
        );
        return exists ? prev : [...prev, entry];
      });
    },
    []
  );

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!isRangeOpen) return;

    const handleOutsideClick = (event: PointerEvent) => {
      if (
        rangeDropdownRef.current &&
        !rangeDropdownRef.current.contains(event.target as Node)
      ) {
        setIsRangeOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsRangeOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isRangeOpen]);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 6 },
    }),
    useSensor(KeyboardSensor)
  );

  // Prevent page scroll-chaining / pull-to-refresh only during an active drag
  useEffect(() => {
    if (!activeId) return;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overscrollBehavior = "none";
    return () => {
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [activeId]);

  const refreshBoard = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/applications", { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to load applications");
      }
      const data = (await res.json()) as {
        applications: ApplicationWithConfidence[];
        user: {
          gmailConnected: boolean;
          lastSyncedAt: string | null;
          isStudent?: boolean | null;
        };
      };
      setApplications(data.applications);
      setGmailConnected(data.user.gmailConnected);
      setLastSyncedAt(data.user.lastSyncedAt);
      if (data.user.isStudent !== undefined) {
        setIsStudent(data.user.isStudent);
      }
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load applications"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSyncing) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/sync/status", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const statusData = (await res.json()) as SyncStatusResponse;
        setGmailConnected(statusData.gmailConnected);
        setLastSyncedAt(statusData.lastSyncedAt);

        if (!statusData.syncInProgress) {
          setIsSyncing(false);
          if (statusData.jobState === "failed" && statusData.failedReason) {
            setErrorMessage(`Sync failed: ${statusData.failedReason}`);
          }
          await refreshBoard();
        }
      } catch {
        // Transient polling failure; retry on next tick
      }
    };

    const interval = setInterval(() => void poll(), 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isSyncing, refreshBoard]);

  const handleSync = async () => {
    setErrorMessage(null);
    setIsSyncing(true);
    const activeLookback = UNLOCKED_LOOKBACK_DAYS.has(lookbackDays)
      ? lookbackDays
      : 7;
    const clampedMax = Math.min(
      Math.max(Math.trunc(maxEmails || 1), 1),
      MAX_AVAILABLE_EMAILS
    );
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookbackDays: activeLookback,
          maxEmails: clampedMax,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        queued?: boolean;
      } | null;

      if (!res.ok) {
        setIsSyncing(false);
        setErrorMessage(data?.error ?? "Unable to start Gmail sync");
        return;
      }
    } catch {
      setIsSyncing(false);
      setErrorMessage("Network error while starting sync");
    }
  };

  const handleMove = useCallback(
    async (applicationId: string, toStatus: ApplicationStatus) => {
      const target = applications.find((a) => a.id === applicationId);
      if (!target || target.status === toStatus) {
        return;
      }

      const snapshot = applications;
      setErrorMessage(null);

      // Optimistic update
      setApplications((prev) =>
        prev.map((app) =>
          app.id === applicationId
            ? {
                ...app,
                status: toStatus,
                updatedAt: new Date().toISOString(),
              }
            : app
        )
      );

      const isAssessmentInterviewMove =
        (target.status === "assessment" && toStatus === "interview") ||
        (target.status === "interview" && toStatus === "assessment");

      if (isAssessmentInterviewMove) {
        enqueueDateDialog({
          applicationId,
          stage: toStatus,
          mode: "post-drag",
        });
      }

      try {
        const res = await fetch(`/api/applications/${applicationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: toStatus }),
        });

        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? "Failed to update application status");
        }

        const data = (await res.json()) as {
          application: ApplicationWithConfidence;
        };
        setApplications((prev) =>
          prev.map((app) =>
            app.id === applicationId ? data.application : app
          )
        );
      } catch (err) {
        // Rollback optimistic update on failure
        setApplications(snapshot);
        if (isAssessmentInterviewMove) {
          setDateDialogQueue((prev) =>
            prev.filter(
              (item) =>
                !(item.applicationId === applicationId && item.stage === toStatus)
            )
          );
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Could not save status change. Reverted."
        );
      }
    },
    [applications, enqueueDateDialog]
  );

  const handleDelete = useCallback(
    async (applicationId: string) => {
      setErrorMessage(null);

      const res = await fetch(`/api/applications/${applicationId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete application");
      }

      setApplications((prev) => prev.filter((app) => app.id !== applicationId));
      setToastMessage("Application deleted");
    },
    []
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const groupedByStatus = useMemo(() => {
    const groups: Record<ApplicationStatus, ApplicationWithConfidence[]> = {
      campus_drive: [],
      applied: [],
      assessment: [],
      interview: [],
      offer: [],
      rejected: [],
      needs_review: [],
    };
    for (const app of applications) {
      groups[app.status].push(app);
    }
    return groups;
  }, [applications]);

  const showCampusDrives =
    isStudent === true || groupedByStatus.campus_drive.length > 0;

  const visibleStatuses: readonly ApplicationStatus[] = showCampusDrives
    ? APPLICATION_STATUSES
    : NON_STUDENT_STATUSES;

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const toStatus = String(over.id) as ApplicationStatus;
    if (!visibleStatuses.includes(toStatus)) return;

    void handleMove(String(active.id), toStatus);
  };

  const activeApplication = useMemo(
    () => applications.find((a) => a.id === activeId) ?? null,
    [applications, activeId]
  );

  const moveTargetApplication = useMemo(
    () => applications.find((a) => a.id === moveTargetId) ?? null,
    [applications, moveTargetId]
  );

  const stageCounts = useMemo<Record<ApplicationStatus, number>>(
    () => ({
      campus_drive: groupedByStatus.campus_drive.length,
      applied: groupedByStatus.applied.length,
      assessment: groupedByStatus.assessment.length,
      interview: groupedByStatus.interview.length,
      offer: groupedByStatus.offer.length,
      rejected: groupedByStatus.rejected.length,
      needs_review: groupedByStatus.needs_review.length,
    }),
    [groupedByStatus]
  );

  return (
    <div className="space-y-5 max-md:space-y-4">
      {!gmailConnected && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-sm">
              <p className="font-semibold">Reconnect Gmail required</p>
              <p className="text-xs text-amber-800">
                Your Gmail connection is disconnected or needs read-only
                permission before syncing emails.
              </p>
            </div>
          </div>
          <Link
            href="/settings"
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[#111827] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8]"
          >
            Reconnect Gmail
          </Link>
        </div>
      )}

      <div className="relative flex flex-col justify-between gap-2 md:flex-row md:items-end md:gap-4">
        <div className="max-md:contents md:block">
          <div className="mb-1 flex items-center gap-2 max-md:order-2 max-md:mb-0 max-md:justify-center">
            <span
              className={cn(
                "h-2.5 w-2.5 shrink-0 rounded-full",
                isSyncing
                  ? "animate-pulse bg-[#F59E0B]"
                  : gmailConnected
                    ? "bg-[#059669]"
                    : "bg-rose-500"
              )}
            />
            <span
              suppressHydrationWarning
              className="text-sm font-medium text-[#6B7280] max-md:text-[15px] max-md:text-[#374151]"
            >
              {formatSyncTime(lastSyncedAt)}
              {isSyncing ? " • Syncing emails..." : ""}
            </span>
            <button
              type="button"
              onClick={() => void refreshBoard()}
              disabled={isLoading}
              aria-label="Refresh board"
              title="Refresh board"
              className="hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#FAF7F0] hover:text-[#111827] disabled:opacity-50"
            >
              <RefreshCw
                className={cn("h-4 w-4", isLoading && "animate-spin")}
                aria-hidden="true"
              />
            </button>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827] max-md:order-1 max-md:w-full max-md:text-center sm:text-3xl">
            Application Board
          </h1>
        </div>

        <div className="max-md:contents md:flex md:flex-wrap md:items-center md:gap-2">
          <div className="flex items-center gap-2 max-md:order-3 max-md:mt-2 max-md:flex-wrap max-md:justify-center">
            <div ref={rangeDropdownRef} className="relative">
              <button
                type="button"
                id="sync-lookback-days"
                aria-haspopup="listbox"
                aria-expanded={isRangeOpen}
                aria-label="Fetch emails from last N days"
                disabled={isSyncing}
                onClick={() => setIsRangeOpen((prev) => !prev)}
                className="flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs shadow-2xs transition-colors hover:bg-[#FAF7F0] focus-visible:outline-2 focus-visible:outline-[#1D4ED8] disabled:opacity-50 max-md:h-10 max-md:px-3"
              >
                <span className="font-medium text-[#6B7280]">Range</span>
                <span className="font-medium text-[#111827]">
                  Last {lookbackDays} days
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-[#6B7280] transition-transform",
                    isRangeOpen && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>

              {isRangeOpen && (
                <div
                  role="listbox"
                  aria-label="Email range options"
                  className="absolute right-0 top-full z-40 mt-1.5 w-44 rounded-2xl border border-[#EFECE3] bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(17,24,39,0.2)] max-md:left-0 max-md:right-auto"
                >
                  {LOOKBACK_DAY_OPTIONS.map((days) => {
                    const isUnlocked = UNLOCKED_LOOKBACK_DAYS.has(days);
                    const isSelected = lookbackDays === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={!isUnlocked}
                        title={
                          isUnlocked
                            ? `Sync emails from last ${days} days`
                            : "Locked for now"
                        }
                        onClick={() => {
                          if (!isUnlocked) return;
                          setLookbackDays(days);
                          setIsRangeOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors",
                          isUnlocked
                            ? isSelected
                              ? "bg-[#FAF7F0] font-semibold text-[#111827]"
                              : "text-[#374151] hover:bg-[#FAF7F0]"
                            : "cursor-not-allowed text-[#9CA3AF]"
                        )}
                      >
                        <span>Last {days} days</span>
                        {isUnlocked ? (
                          isSelected && (
                            <Check
                              className="h-3.5 w-3.5 text-[#1D4ED8]"
                              aria-hidden="true"
                            />
                          )
                        ) : (
                          <Lock
                            className="h-3 w-3 shrink-0 text-[#9CA3AF]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 shadow-2xs max-md:h-10 max-md:px-3">
              <label
                htmlFor="sync-max-emails"
                className="text-xs font-medium text-[#6B7280]"
              >
                Max
              </label>
              <input
                id="sync-max-emails"
                aria-label={`Maximum emails per sync (up to ${MAX_AVAILABLE_EMAILS}; ${MAX_EMAILS_CAP - MAX_AVAILABLE_EMAILS} more locked)`}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_AVAILABLE_EMAILS}
                value={maxEmailsInput}
                disabled={isSyncing}
                onChange={(e) => {
                  const raw = e.target.value;
                  const isMobile =
                    window.matchMedia("(max-width: 767px)").matches;
                  if (isMobile && raw === "") {
                    setMaxEmailsInput("");
                    return;
                  }
                  const val = Number(raw);
                  if (Number.isNaN(val)) {
                    if (isMobile) return;
                    setMaxEmails(1);
                    setMaxEmailsInput("1");
                  } else {
                    const clamped = Math.min(
                      Math.max(Math.trunc(val), 1),
                      MAX_AVAILABLE_EMAILS
                    );
                    setMaxEmails(clamped);
                    setMaxEmailsInput(String(clamped));
                  }
                }}
                onBlur={() => {
                  if (maxEmailsInput === "") {
                    setMaxEmailsInput(String(maxEmails));
                  }
                }}
                className="w-10 bg-transparent text-center text-xs font-medium text-[#111827] focus:outline-none disabled:opacity-50 max-md:w-12 max-md:rounded-md max-md:bg-[#FAF7F0]/80 max-md:py-0.5"
              />
              <span className="text-[11px] text-[#9CA3AF]">
                / {MAX_AVAILABLE_EMAILS}
              </span>
              <span
                title={`${MAX_EMAILS_CAP - MAX_AVAILABLE_EMAILS} more emails (up to ${MAX_EMAILS_CAP}) locked for now`}
                aria-label={`Up to ${MAX_EMAILS_CAP} emails locked`}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#FAF7F0] px-1.5 py-0.5 text-[10px] font-medium text-[#9CA3AF] max-md:border max-md:border-[#E5E7EB] max-md:px-2 max-md:text-[11px] max-md:text-[#6B7280]"
              >
                <Lock className="h-2.5 w-2.5 max-md:h-3 max-md:w-3" aria-hidden="true" />
                <span>{MAX_EMAILS_CAP}</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void refreshBoard()}
            disabled={isLoading}
            className="hidden h-9 min-w-[78px] shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] bg-white px-4 text-xs font-medium text-[#111827] shadow-2xs transition-colors hover:bg-[#FAF7F0] disabled:opacity-50 md:inline-flex"
          >
            Refresh
          </button>

          <div className="max-md:order-4 max-md:mt-1 max-md:flex max-md:items-center max-md:justify-center max-md:gap-3 md:contents">
            {/* Mobile-only compact layout switch (< 768px) */}
            <ToggleGroup
              value={mobileView}
              onValueChange={handleMobileViewChange}
              aria-label="Board layout view"
              className="h-10 p-1 md:hidden"
            >
              <ToggleGroupItem
                value="horizontal"
                aria-label="Horizontal board view"
                indicatorClassName="border border-[#E5E7EB] bg-white shadow-2xs"
                className="h-8 min-h-0 px-2.5 text-[11px] data-[state=on]:text-[#111827]"
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Horizontal</span>
              </ToggleGroupItem>
              <ToggleGroupItem
                value="vertical"
                aria-label="Vertical board view"
                indicatorClassName="border border-[#E5E7EB] bg-white shadow-2xs"
                className="h-8 min-h-0 px-2.5 text-[11px] data-[state=on]:text-[#111827]"
              >
                <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Vertical</span>
              </ToggleGroupItem>
            </ToggleGroup>

            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={isSyncing}
              className="inline-flex h-9 min-w-[120px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#111827] px-4 text-xs font-medium text-white shadow-xs transition-all hover:bg-[#1D4ED8] hover:shadow-[0_4px_14px_rgba(29,78,216,0.28)] active:scale-[0.98] disabled:opacity-50 max-md:h-10 max-md:min-w-0"
            >
              <RefreshCw
                className={isSyncing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"}
              />
              {isSyncing ? "Syncing..." : "Sync Gmail"}
            </button>
          </div>
        </div>

        <div
          role="alert"
          aria-hidden={!errorMessage}
          className={cn(
            "absolute inset-x-0 top-full z-30 mt-2 flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 shadow-sm transition-opacity duration-150 motion-reduce:transition-none",
            errorMessage ? "opacity-100" : "pointer-events-none opacity-0"
          )}
        >
          <span className="min-w-0 truncate">{errorMessage ?? ""}</span>
          <button
            type="button"
            tabIndex={errorMessage ? 0 : -1}
            onClick={() => setErrorMessage(null)}
            className="shrink-0 text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      </div>

      {isLoading && applications.length === 0 ? (
        <div className="w-full overflow-hidden rounded-3xl border border-[#EFECE3] bg-[#FAF7F0]/60 p-2.5">
          <div className="w-full overflow-x-auto p-1">
            <div className="grid min-h-[460px] min-w-[1040px] grid-cols-6 gap-3.5">
              {APPLICATION_STATUSES.map((status) => (
                <div
                  key={status}
                  className="h-[440px] animate-pulse rounded-2xl bg-[#EFECE3]/60"
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {applications.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E5E7EB] bg-white/80 px-6 py-8 text-center">
              <Inbox className="mb-2 h-6 w-6 text-[#9CA3AF]" />
              <p className="text-sm font-semibold text-[#111827]">
                No tracked applications yet
              </p>
              <p className="mt-1 max-w-md text-xs text-[#6B7280]">
                Connect your Google account in Settings and click Sync Gmail to
                automatically classify job-related emails into your board.
              </p>
            </div>
          )}

          <DndContext
            id="kanban-board-dnd"
            sensors={sensors}
            collisionDetection={closestCorners}
            autoScroll={{ threshold: { x: 0.15, y: 0.15 }, acceleration: 10 }}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className="w-full rounded-3xl border border-[#EFECE3] bg-[#FAF7F0]/60 p-2.5">
              <div
                className={cn(
                  "w-full p-1",
                  mobileView === "vertical"
                    ? "max-md:overflow-visible md:overflow-x-auto"
                    : "overflow-x-auto overscroll-x-contain",
                  mobileView === "horizontal" &&
                    !activeId &&
                    "max-md:snap-x max-md:snap-proximity",
                  activeId && "max-md:overscroll-none"
                )}
              >
                <div
                  key={viewSwitchTick > 0 ? `${mobileView}-${viewSwitchTick}` : "board"}
                  className={cn(
                    showCampusDrives
                      ? "md:grid md:min-h-[460px] md:min-w-[1520px] md:grid-cols-7 md:gap-3.5"
                      : "md:grid md:min-h-[460px] md:min-w-[1220px] md:grid-cols-6 md:gap-3.5",
                    viewSwitchTick > 0 && "max-md:animate-board-view-switch",
                    mobileView === "vertical"
                      ? "max-md:flex max-md:flex-col max-md:gap-5"
                      : "max-md:flex max-md:w-max max-md:gap-3"
                  )}
                >
                  {visibleStatuses.map((status) => (
                    <KanbanColumn
                      key={status}
                      status={status}
                      applications={groupedByStatus[status]}
                      mobileView={mobileView}
                      showLeftoverStudentNote={
                        status === "campus_drive" &&
                        isStudent !== true &&
                        groupedByStatus.campus_drive.length > 0
                      }
                      moveTargetId={moveTargetId}
                      onOpenMoveMenu={(id) => setMoveTargetId(id)}
                      onManualMove={(id, to) => void handleMove(id, to)}
                      onDelete={handleDelete}
                      onEditStageDate={(applicationId, stage) =>
                        enqueueDateDialog({
                          applicationId,
                          stage,
                          mode: "chip",
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            <DragOverlay>
              {activeApplication ? (
                <KanbanCard application={activeApplication} isOverlay />
              ) : null}
            </DragOverlay>
          </DndContext>
        </>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-[#EFECE3] bg-[#111827] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

      {moveTargetApplication && (
        <MoveStageSheet
          open={Boolean(moveTargetApplication)}
          onOpenChange={(open) => {
            if (!open) setMoveTargetId(null);
          }}
          company={moveTargetApplication.company}
          currentStatus={moveTargetApplication.status}
          stageCounts={stageCounts}
          visibleStatuses={visibleStatuses}
          onSelectStage={(stage) =>
            void handleMove(moveTargetApplication.id, stage)
          }
        />
      )}

      <StudentOnboardingDialog
        open={isStudent === null}
        onResolved={(choice) => setIsStudent(choice)}
      />

      <StageDateDialog
        key={`${dateDialogQueue[0]?.applicationId ?? "none"}-${dateDialogQueue[0]?.stage ?? "none"}-${dateDialogQueue[0]?.mode ?? "none"}`}
        open={dateDialogQueue.length > 0}
        mode={dateDialogQueue[0]?.mode ?? "chip"}
        application={
          dateDialogQueue[0]
            ? applications.find(
                (a) => a.id === dateDialogQueue[0].applicationId
              ) ?? null
            : null
        }
        stage={dateDialogQueue[0]?.stage ?? null}
        onClose={() => setDateDialogQueue((prev) => prev.slice(1))}
        onSaved={(updatedApp, message) => {
          setApplications((prev) =>
            prev.map((app) => (app.id === updatedApp.id ? updatedApp : app))
          );
          setToastMessage(message);
          setErrorMessage(null);
          setDateDialogQueue((prev) => prev.slice(1));
        }}
        onError={(msg) => setErrorMessage(msg)}
      />
    </div>
  );
}
