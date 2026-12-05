import { describe, expect, it } from "vitest";
import {
  APPLICATION_STATUSES,
  canMove,
  type ApplicationStatus,
} from "../lib/status";

describe("canMove", () => {
  describe("manual transitions (isManual = true)", () => {
    it("allows any transition including backward, same-state, and needs_review", () => {
      for (const from of APPLICATION_STATUSES) {
        for (const to of APPLICATION_STATUSES) {
          expect(canMove(from, to, true)).toBe(true);
        }
      }
    });
  });

  describe("automated transitions (isManual = false)", () => {
    it("allows strictly forward transitions along campus_drive < applied < assessment < interview < offer", () => {
      const forwardPairs: Array<[ApplicationStatus, ApplicationStatus]> = [
        ["campus_drive", "applied"],
        ["campus_drive", "assessment"],
        ["campus_drive", "interview"],
        ["campus_drive", "offer"],
        ["applied", "assessment"],
        ["applied", "interview"],
        ["applied", "offer"],
        ["assessment", "interview"],
        ["assessment", "offer"],
        ["interview", "offer"],
      ];

      for (const [from, to] of forwardPairs) {
        expect(canMove(from, to, false)).toBe(true);
      }
    });

    it("disallows backward transitions along the pipeline", () => {
      const backwardPairs: Array<[ApplicationStatus, ApplicationStatus]> = [
        ["applied", "campus_drive"],
        ["assessment", "campus_drive"],
        ["assessment", "applied"],
        ["interview", "campus_drive"],
        ["interview", "applied"],
        ["interview", "assessment"],
        ["offer", "campus_drive"],
        ["offer", "applied"],
        ["offer", "assessment"],
        ["offer", "interview"],
      ];

      for (const [from, to] of backwardPairs) {
        expect(canMove(from, to, false)).toBe(false);
      }
    });

    it("disallows same-state transitions", () => {
      for (const status of APPLICATION_STATUSES) {
        expect(canMove(status, status, false)).toBe(false);
      }
    });

    it("allows moving to rejected from any other status", () => {
      for (const from of APPLICATION_STATUSES) {
        if (from === "rejected") continue;
        expect(canMove(from, "rejected", false)).toBe(true);
      }
    });

    it("disallows automated transitions out of rejected", () => {
      for (const to of APPLICATION_STATUSES) {
        expect(canMove("rejected", to, false)).toBe(false);
      }
    });

    it("disallows automated transitions to or from needs_review (except to rejected)", () => {
      expect(canMove("applied", "needs_review", false)).toBe(false);
      expect(canMove("interview", "needs_review", false)).toBe(false);
      expect(canMove("needs_review", "applied", false)).toBe(false);
      expect(canMove("needs_review", "interview", false)).toBe(false);
      expect(canMove("needs_review", "rejected", false)).toBe(true);
    });

    it("defaults isManual to false", () => {
      expect(canMove("applied", "interview")).toBe(true);
      expect(canMove("interview", "applied")).toBe(false);
    });
  });
});
