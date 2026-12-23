"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useGmailSync } from "@/components/use-gmail-sync";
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
  CheckCircle2,
  Columns3,
  Inbox,
  Search,
  X,
  SlidersHorizontal,
  RefreshCw,
  Rows3,
} from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ApplicationWithConfidence } from "@/lib/db/queries";
import { type DatedStage } from "@/lib/stageEventDate";
import { APPLICATION_STATUSES, STATUS_LABELS, type ApplicationStatus } from "@/lib/status";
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
  const [syncOptions, setSyncOptions] = useState(false);
  const [maxEmails, setMaxEmails] = useState(MAX_AVAILABLE_EMAILS);
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<ApplicationStatus | "all">("all");
  const [isLoading, setIsLoading] = useState(false);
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
      const res = await fetch("/api/applications", {
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });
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

  const { isSyncing, startSync } = useGmailSync(async (status) => {
    setGmailConnected(status.gmailConnected);
    setLastSyncedAt(status.lastSyncedAt);
    await refreshBoard();
    if (status.jobState === "failed") {
      setErrorMessage(status.failedReason ?? "Gmail sync failed. Please try again.");
    }
  }, setErrorMessage);

  const handleSync = () => {
    setErrorMessage(null);
    return startSync({
      lookbackDays: UNLOCKED_LOOKBACK_DAYS.has(lookbackDays) ? lookbackDays : 7,
      maxEmails: Math.min(Math.max(Math.trunc(maxEmails || 1), 1), MAX_AVAILABLE_EMAILS),
    });
  };

  const handleMove = useCallback(
    async (applicationId: string, toStatus: ApplicationStatus) => {
      const target = applications.find((a) => a.id === applicationId);
      if (!target || target.status === toStatus) {
        return;
      }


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
        setToastMessage(target.company + " moved to " + STATUS_LABELS[toStatus]);
      } catch (err) {
        // Rollback optimistic update on failure
        setApplications(prev => prev.map(app => app.id === target.id ? target : app));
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

  const search = query.trim().toLowerCase();
  const filteredStages = visibleStatuses.filter(stage =>
    stageFilter === "all" || stage === stageFilter
  );
  const columns = filteredStages.map(stage => ({
    stage,
    items: groupedByStatus[stage].filter(app =>
      !search || (app.company + " " + app.role).toLowerCase().includes(search)
    ),
  }));
  const total = columns.reduce((sum, column) => sum + column.items.length, 0);

  return (
    <div className="workspace">
      <div className="board-heading">
        <div>
          <h1>Application Board</h1>
          <div className="sync-stamp" role="status">
            <span suppressHydrationWarning>{isSyncing ? "Syncing Gmail…" : formatSyncTime(lastSyncedAt)}</span>
            <button type="button" onClick={() => void refreshBoard()} disabled={isLoading || isSyncing}
              aria-label="Refresh board" title="Refresh board">
              <RefreshCw size={15} className={isLoading ? "animate-spin" : ""}/>
            </button>
          </div>
        </div>
        <div className="sync-actions">
          <button className="action secondary" type="button" aria-expanded={syncOptions}
            aria-controls="sync-options" onClick={() => setSyncOptions(open => !open)}>
            <SlidersHorizontal size={17}/> Sync options
          </button>
          <button type="button" className="action primary" onClick={() => void handleSync()}
            disabled={isSyncing || isLoading}>
            <RefreshCw size={17} className={isSyncing ? "animate-spin" : ""}/>
            {isSyncing ? "Syncing…" : "Sync Gmail"}
          </button>
        </div>
      </div>
      <div id="sync-options" hidden={!syncOptions} className="sync-options">
        <label>Email range
          <select value={lookbackDays} onChange={e => setLookbackDays(Number(e.target.value))} disabled={isSyncing}>
            {LOOKBACK_DAY_OPTIONS.map(days => (
              <option key={days} value={days} disabled={!UNLOCKED_LOOKBACK_DAYS.has(days)}>
                Last {days} days{UNLOCKED_LOOKBACK_DAYS.has(days) ? "" : " (locked)"}
              </option>
            ))}
          </select>
        </label>
        <label>Max emails
          <select value={maxEmails} onChange={e => setMaxEmails(Number(e.target.value))} disabled={isSyncing}>
            {Array.from({ length:MAX_AVAILABLE_EMAILS }, (_, i) => <option key={i}>{i+1}</option>)}
          </select>
        </label>
        <p>Board sync checks up to {MAX_AVAILABLE_EMAILS} new emails from the last {lookbackDays} days. Already processed emails are skipped.</p>
      </div>
      {!gmailConnected && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-sm">
              <p className="font-semibold">Connect Gmail to sync</p>
              <p className="text-xs text-amber-800">
                Allow read-only access to find recruiter updates.
              </p>
            </div>
          </div>
          <Link
            href="/settings"
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[#111827] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8]"
          >
            Gmail settings
          </Link>
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="board-alert">
          <span>{errorMessage}</span>
          <button aria-label="Dismiss error" onClick={() => setErrorMessage(null)}><X size={18}/></button>
        </div>
      )}
      <div className="board-tools">
        <div className="board-search">
          <Search size={18} aria-hidden="true"/>
          <input type="search" aria-label="Search applications" placeholder="Search company or role"
            value={query} onChange={e => setQuery(e.target.value)}/>
        </div>
        <select aria-label="Filter by stage" value={stageFilter}
          onChange={e => setStageFilter(e.target.value as ApplicationStatus | "all")}>
          <option value="all">All stages ({applications.length})</option>
          {visibleStatuses.map(stage =>
            <option key={stage} value={stage}>{STATUS_LABELS[stage]} ({stageCounts[stage]})</option>
          )}
        </select>
        <span role="status">{total} {total === 1 ? "application" : "applications"}</span>
        <ToggleGroup value={mobileView} onValueChange={handleMobileViewChange}
          aria-label="Board layout" className="layout-switch">
          <ToggleGroupItem value="horizontal" aria-label="Column view">
            <Columns3 size={17}/><span>Columns</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="vertical" aria-label="List view">
            <Rows3 size={17}/><span>List</span>
          </ToggleGroupItem>
        </ToggleGroup>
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
          {total === 0 && applications.length > 0 && (
            <div className="no-results">
              <Search size={24}/>
              <h2>No matching applications</h2>
              <button onClick={() => { setQuery(""); setStageFilter("all"); }}>Clear filters</button>
            </div>
          )}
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

          {total > 0 && <DndContext
            id="kanban-board-dnd"
            sensors={sensors}
            collisionDetection={closestCorners}
            autoScroll={{ threshold: { x: 0.15, y: 0.15 }, acceleration: 10 }}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className="board-scroll" data-layout={mobileView} data-dragging={Boolean(activeId)}>
              <div
                key={viewSwitchTick}
                className={cn("application-columns", viewSwitchTick > 0 && "animate-board-view-switch")}
                data-single={columns.length === 1}
              >
                  {columns.map(({stage: status, items}) => (
                    <KanbanColumn
                      key={status}
                      status={status}
                      applications={items}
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

            <DragOverlay>
              {activeApplication ? (
                <KanbanCard application={activeApplication} isOverlay />
              ) : null}
            </DragOverlay>
          </DndContext>}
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
