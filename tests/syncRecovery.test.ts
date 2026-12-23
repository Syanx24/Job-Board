import { describe, expect, it, vi } from "vitest";
import type { gmail_v1 } from "@googleapis/gmail";
import { isGmailAuthError } from "../lib/gmail/client";
import { fetchEmails } from "../lib/gmail/fetchEmails";
import { parseEmail } from "../lib/gmail/parseEmail";
import { processSyncJob, type SyncProcessorDeps } from "../worker/syncProcessor";

function mailbox() {
  const list = vi.fn().mockResolvedValue({
    data: { messages: [{ id: "new" }, { id: "old" }] },
  });
  const history = vi.fn();
  const get = vi.fn(async ({ id }: { id: string }) => ({
    data: { id, internalDate: id === "old" ? "1000" : "2000" },
  }));
  const gmail = {
    users: {
      messages: { list, get },
      getProfile: async () => ({ data: { historyId: "90" } }),
      history: { list: history },
    },
  } as unknown as gmail_v1.Gmail;
  return { list, history, get, gmail };
}

describe("sync recovery", () => {
  it("skips seen and duplicate IDs before the limit, even across pages", async () => {
    const { list, get, gmail } = mailbox();
    list.mockResolvedValueOnce({
      data: { messages: [{ id: "seen" }, { id: "seen" }], nextPageToken: "next" },
    });
    const lookup = vi.fn(async () => new Set(["seen"]));
    const result = await fetchEmails(gmail, { maxEmails: 1, getProcessedMessageIds: lookup });
    expect(result.skippedCount).toBe(1);
    expect(result.historyId).toBeNull();
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenCalledTimes(1);
    expect(result.messages[0].id).toBe("new");
  });

  it("replays a partial history record and never jumps past unseen mail", async () => {
    const { history, gmail } = mailbox();
    history.mockResolvedValue({ data: {
      historyId: "999",
      history: [
        { id: "11", messagesAdded: [{ message: { id: "skip" } }] },
        { id: "12", messagesAdded: [{ message: { id: "a" } }, { message: { id: "b" } }] },
      ],
    } });
    const result = await fetchEmails(gmail, {
      historyId: "10", maxEmails: 1,
      getProcessedMessageIds: async () => new Set(["skip"]),
    });
    expect(result.historyId).toBe("11");
    expect(result.messages.map(m => m.id)).toEqual(["a"]);
    const next = await fetchEmails(gmail, {
      historyId: result.historyId, maxEmails: 1,
      getProcessedMessageIds: async () => new Set(["skip", "a"]),
    });
    expect(next.historyId).toBe("999");
    expect(next.messages.map(m => m.id)).toEqual(["b"]);
  });

  it("falls back on expired history and tolerates deleted messages", async () => {
    const { history, get, gmail } = mailbox();
    history.mockRejectedValue({ response: { status: 404 } });
    get.mockRejectedValueOnce({ code: 404 });
    const result = await fetchEmails(gmail, { historyId: "1" });
    expect(result.mode).toBe("full");
    expect(result.messages.map(m => m.id)).toEqual(["old"]);
  });

  it("does not disconnect Gmail when the quota is exhausted", () => {
    expect(isGmailAuthError({ status: 403, message: "rateLimitExceeded" })).toBe(false);
    expect(isGmailAuthError({ status: 401 })).toBe(true);
    expect(isGmailAuthError({ response: {
      status: 403, data: { error: { errors: [{ reason: "insufficientPermissions" }] } },
    } })).toBe(true);
  });

  it("preserves successful messages and only retries missing ones before committing", async () => {
    const { gmail, get } = mailbox();
    const processed = new Set<string>();
    const lookup = vi.fn(async () => processed);
    const save = vi.fn();
    const order: string[] = [];
    let quota = true;
    const deps: SyncProcessorDeps = {
      getUserById: async () => ({
        id: "u1", clerkId: "c1", isStudent: false, gmailConnected: true,
        lastSyncedAt: null, lastHistoryId: null,
      }),
      getProcessedMessageIds: lookup,
      createGmailClient: async () => gmail,
      fetchEmails,
      parseEmail,
      classifyEmail: async (email) => {
        order.push(email.messageId);
        if (email.messageId === "new" && quota) {
          return { ok: false, transient: true, error: "quota" };
        }
        return { ok: true, data: {
          company: null, role: null, is_job_related: false, status: null,
          confidence: 1, date_kind: "none", time_phrase: null, date_phrase: null,
          timezone_phrase: null,
        } };
      },
      upsertFromClassification: async () => ({ action: "ignored" }),
      recordProcessedEmail: async ({ messageId }) => { processed.add(messageId); },
      updateUserSyncState: save,
      markUserGmailDisconnected: vi.fn(),
    };
    await expect(processSyncJob("u1", deps)).rejects.toThrow("classification failed");
    expect(order).toEqual(["old", "new"]);
    expect([...processed]).toEqual(["old"]);
    expect(save).not.toHaveBeenCalled();

    quota = false;
    await processSyncJob("u1", deps);
    expect(order).toEqual(["old", "new", "new"]);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenCalledTimes(3);
    expect(save).toHaveBeenCalledExactlyOnceWith("u1", "90");

    await expect(processSyncJob("u1", deps, Date.now() - 300_000)).rejects.toThrow("timed out");
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
