import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { deleteAllUserData } from "@/lib/db/queries";
import { logger } from "@/lib/logger";

export async function DELETE() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const deleted = await deleteAllUserData(clerkId);
    logger.info("api.account.deleted", { clerkId, deleted });
    return NextResponse.json({ deleted });
  } catch (err) {
    logger.error("api.account.delete_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to delete account data" },
      { status: 500 }
    );
  }
}
