import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { setUserGmailConnected } from "@/lib/db/queries";
import { createGmailClientForUser, isGmailAuthError } from "@/lib/gmail/client";
import { logger } from "@/lib/logger";

export async function POST() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await requireAuthenticatedUser();
    const gmailClient = await createGmailClientForUser(clerkId);
    await gmailClient.users.getProfile({ userId: "me" });
    await setUserGmailConnected(user.id, true);

    logger.info("api.account.gmail_connected", { userId: user.id });

    return NextResponse.json({ gmailConnected: true });
  } catch (err) {
    if (isGmailAuthError(err)) {
      logger.warn("api.account.gmail_connect_needs_reauth", {
        clerkId,
        reason: err instanceof Error ? err.message : "auth_error",
      });
      return NextResponse.json(
        {
          gmailConnected: false,
          needsReauth: true,
          error:
            err instanceof Error
              ? err.message
              : "Google Gmail read-only permission is required.",
        },
        { status: 400 }
      );
    }

    logger.error("api.account.gmail_connect_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to verify Gmail connection" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const user = await requireAuthenticatedUser();
    await setUserGmailConnected(user.id, false);

    logger.info("api.account.gmail_disconnected", { userId: user.id });

    return NextResponse.json({ gmailConnected: false });
  } catch (err) {
    logger.error("api.account.gmail_disconnect_failed", {
      clerkId,
      reason: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json(
      { error: "Failed to disconnect Gmail" },
      { status: 500 }
    );
  }
}
