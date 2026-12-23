"use client";

import { useEffect, useRef, useState } from "react";
import { syncGmail, type SyncStatus } from "@/lib/syncClient";

export function useGmailSync(
  onFinish: (status: SyncStatus) => void | Promise<void>,
  onError: (message: string) => void
) {
  const [isSyncing, setIsSyncing] = useState(false);
  const current = useRef<AbortController | null>(null);

  useEffect(() => () => current.current?.abort(), []);

  async function startSync(options: Parameters<typeof syncGmail>[0] = {}) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setIsSyncing(true);
    try {
      const status = await syncGmail(options, controller.signal);
      if (!controller.signal.aborted) await onFinish(status);
    } catch (err) {
      if (!controller.signal.aborted) {
        onError(err instanceof Error && err.name === "Error"
          ? err.message
          : "Gmail sync could not be confirmed. Please try again.");
      }
    } finally {
      current.current = null;
      if (!controller.signal.aborted) setIsSyncing(false);
    }
  }

  return { isSyncing, startSync };
}
