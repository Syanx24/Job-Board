import { describe, expect, it, vi } from "vitest";
import type { gmail_v1 } from "@googleapis/gmail";
import {
  buildGmailQuery,
  clampLookbackDays,
  clampMaxEmails,
  fetchEmails,
  MAX_ALLOWED_EMAILS_PER_SYNC,
} from "../lib/gmail/fetchEmails";

describe("fetchEmails lookbackDays and maxEmails cap", () => {
  it("clamps lookbackDays between 1 and 365", () => {
    expect(clampLookbackDays(undefined)).toBe(30);
    expect(clampLookbackDays(0)).toBe(1);
    expect(clampLookbackDays(-5)).toBe(1);
    expect(clampLookbackDays(90)).toBe(90);
    expect(clampLookbackDays(999)).toBe(365);
  });

  it("clamps maxEmails between 1 and 50", () => {
    expect(clampMaxEmails(undefined)).toBe(50);
    expect(clampMaxEmails(0)).toBe(1);
    expect(clampMaxEmails(-10)).toBe(1);
    expect(clampMaxEmails(25)).toBe(25);
    expect(clampMaxEmails(100)).toBe(MAX_ALLOWED_EMAILS_PER_SYNC);
  });

  it("builds a Gmail query using the requested lookbackDays", () => {
    expect(buildGmailQuery(14)).toContain("newer_than:14d");
    expect(buildGmailQuery(90)).toContain("newer_than:90d");
  });

  it("uses newer_than:<lookbackDays>d and enforces max 50 emails even if higher is passed", async () => {
    const listMock = vi.fn(async () => ({
      data: { messages: [{ id: "m-1" }, { id: "m-2" }] },
    }));
    const getProfileMock = vi.fn(async () => ({
      data: { historyId: "hist-500" },
    }));
    const getMessageMock = vi.fn(async ({ id }: { id: string }) => ({
      data: { id, threadId: `t-${id}` },
    }));
    const historyListMock = vi.fn();

    const mockClient = {
      users: {
        messages: {
          list: listMock,
          get: getMessageMock,
        },
        getProfile: getProfileMock,
        history: {
          list: historyListMock,
        },
      },
    } as unknown as gmail_v1.Gmail;

    const result = await fetchEmails(mockClient, {
      historyId: "hist-100",
      lookbackDays: 60,
      maxEmails: 120,
    });

    expect(historyListMock).not.toHaveBeenCalled();
    expect(listMock).toHaveBeenCalledWith({
      userId: "me",
      q: buildGmailQuery(60),
      maxResults: 50,
    });
    expect(result.mode).toBe("full");
    expect(result.messages).toHaveLength(2);
    expect(result.historyId).toBe("hist-500");
  });
});
