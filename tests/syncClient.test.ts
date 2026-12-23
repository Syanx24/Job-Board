import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncGmail } from "../lib/syncClient";

const fetchMock = vi.fn();
const accepted = () => Response.json({ queued: true, jobId: "41" }, { status: 202 });
const state = (jobState: string) => Response.json({ jobState, gmailConnected: true });

describe("Gmail sync polling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for the POST and never overlaps requests or polls a different job", async () => {
    const start = Promise.withResolvers<Response>();
    const poll = Promise.withResolvers<Response>();
    fetchMock.mockReturnValueOnce(start.promise)
      .mockReturnValueOnce(poll.promise)
      .mockResolvedValueOnce(state("completed"));
    const result = syncGmail({}, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(4000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    start.resolve(accepted());
    await vi.advanceTimersByTimeAsync(9000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/sync/status?jobId=41");
    poll.resolve(state("active"));
    await vi.advanceTimersByTimeAsync(5000);
    await expect(result).resolves.toMatchObject({ jobState: "completed" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops on repeated errors", async () => {
    fetchMock.mockResolvedValueOnce(accepted()).mockImplementation(() => Response.json({}, { status: 503 }));
    const result = expect(syncGmail({}, new AbortController().signal)).rejects.toThrow("Could not check");
    await vi.advanceTimersByTimeAsync(30_000);
    await result;
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("recovers from a temporary failure and reports a failed job", async () => {
    fetchMock.mockResolvedValueOnce(accepted()).mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(state("delayed")).mockResolvedValueOnce(state("failed"));
    const result = syncGmail({}, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(result).resolves.toMatchObject({ jobState: "failed" });
  });

  it("stops waiting if no worker takes the job", async () => {
    fetchMock.mockResolvedValueOnce(accepted()).mockImplementation(() => state("waiting"));
    const result = expect(syncGmail({}, new AbortController().signal)).rejects.toThrow(/still queued/);
    await vi.advanceTimersByTimeAsync(60_000);
    await result;
    expect(fetchMock.mock.calls.length).toBeLessThan(12);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("bounds the wait for a stalled active job", async () => {
    fetchMock.mockResolvedValueOnce(accepted()).mockImplementation(() => state("active"));
    const result = expect(syncGmail({}, new AbortController().signal)).rejects.toThrow(/longer than expected/);
    await vi.advanceTimersByTimeAsync(310_000);
    await result;
    expect(fetchMock.mock.calls.length).toBeLessThan(45);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels scheduled polls on navigation", async () => {
    const controller = new AbortController();
    fetchMock.mockResolvedValueOnce(accepted());
    const result = expect(syncGmail({}, controller.signal)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });
});
