export interface SyncStatus {
  gmailConnected: boolean;
  lastSyncedAt: string | null;
  jobState: "completed" | "failed" | "active" | "waiting" | "delayed";
  failedReason: string | null;
}

const WAIT_LIMIT_MS = 5 * 60_000;
const QUEUE_WAIT_MS = 45_000;
const REQUEST_LIMIT_MS = 12_000;

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function syncGmail(
  options: { lookbackDays?: number; maxEmails?: number },
  signal: AbortSignal
): Promise<SyncStatus> {
  const start = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options),
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_LIMIT_MS)]),
  });
  const data = await start.json().catch(() => null);
  if (!start.ok || !data?.jobId) {
    throw new Error(data?.error || "Could not start Gmail sync. Please try again.");
  }

  const url = "/api/sync/status?jobId=" + encodeURIComponent(data.jobId);
  const startedAt = Date.now();
  const deadline = startedAt + WAIT_LIMIT_MS;
  let delay = 1500;
  let failures = 0;
  while (Date.now() < deadline) {
    const hidden = typeof document !== "undefined" && document.hidden;
    await pause(Math.min(hidden ? 20_000 : delay, deadline - Date.now()), signal);
    if (Date.now() >= deadline) break;
    delay = Math.min(delay * 1.5, 8000);

    let response: Response;
    let status: SyncStatus;
    try {
      response = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(Math.min(REQUEST_LIMIT_MS, deadline - Date.now())),
        ]),
      });
      if (response.status >= 500 || response.status === 429) throw new Error();
      status = await response.json().catch(() => null);
    } catch {
      signal.throwIfAborted();
      if (++failures < 3) continue;
      throw new Error("Could not check Gmail sync. Refresh the board in a moment.");
    }

    failures = 0;
    if (response.status === 401 || response.status === 403) {
      throw new Error("Sign in again to check Gmail sync.");
    }
    if (!response.ok || !status?.jobState) {
      throw new Error("Sync status is unavailable. Refresh the board and try again.");
    }
    if (status.jobState === "completed" || status.jobState === "failed") return status;
    if (status.jobState === "waiting" && Date.now() - startedAt >= QUEUE_WAIT_MS) {
      throw new Error("Gmail sync is still queued. Refresh the board later to check for updates.");
    }
    if (status.jobState !== "active" && status.jobState !== "waiting" && status.jobState !== "delayed") {
      throw new Error("Unexpected Gmail sync status. Please try again.");
    }
  }
  throw new Error("Gmail sync is taking longer than expected. It may still finish in the background. Refresh the board later.");
}
