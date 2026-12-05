import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { getApplicationsWithConfidence } from "@/lib/db/queries";
import { logger } from "@/lib/logger";

export async function GET() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await requireAuthenticatedUser();
    const applications = await getApplicationsWithConfidence(user.id);

    return NextResponse.json({
      applications,
      user: {
        gmailConnected: user.gmailConnected,
        lastSyncedAt: user.lastSyncedAt ? user.lastSyncedAt.toISOString() : null,
        isStudent: user.isStudent,
      },
    });
  } catch (err) {
    logger.error("api.applications.get_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to load applications" },
      { status: 500 }
    );
  }
}
