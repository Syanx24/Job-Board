export const APPLICATION_STATUSES = [
  "applied",
  "assessment",
  "interview",
  "offer",
  "rejected",
  "needs_review",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: "Applied",
  assessment: "Assessment",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  needs_review: "Confirm Stage",
};

const FORWARD_ORDER: Partial<Record<ApplicationStatus, number>> = {
  applied: 0,
  assessment: 1,
  interview: 2,
  offer: 3,
};

/**
 * Determines whether an application can transition from `from` to `to`.
 *
 * Rules:
 * - Manual changes (`isManual === true`) are always allowed.
 * - Automated changes (`isManual === false`):
 *   - No-op transitions (`from === to`) are disallowed.
 *   - `rejected` is allowed from any other state.
 *   - `applied < assessment < interview < offer` is strictly forward-only.
 *   - Transitions out of `rejected` or involving `needs_review` require manual action.
 */
export function canMove(
  from: ApplicationStatus,
  to: ApplicationStatus,
  isManual = false
): boolean {
  if (isManual) {
    return true;
  }

  if (from === to) {
    return false;
  }

  if (to === "rejected") {
    return true;
  }

  const fromOrder = FORWARD_ORDER[from];
  const toOrder = FORWARD_ORDER[to];

  if (fromOrder === undefined || toOrder === undefined) {
    return false;
  }

  return toOrder > fromOrder;
}
