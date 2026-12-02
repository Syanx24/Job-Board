import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "./index";
import { users, type User } from "./schema";

/**
 * Resolves the authenticated Clerk user to an internal `users` row.
 * Never accepts or trusts a user ID from client input.
 */
export async function requireAuthenticatedUser(): Promise<User> {
  const { userId: clerkId } = await auth();

  if (!clerkId) {
    throw new Error("Unauthorized");
  }

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.clerkId, clerkId))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(users)
    .values({ clerkId })
    .onConflictDoUpdate({
      target: users.clerkId,
      set: { clerkId },
    })
    .returning();

  return created;
}
