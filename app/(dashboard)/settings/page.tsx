import { Suspense } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { getUserSettingsStats } from "@/lib/db/queries";
import { SettingsClient } from "@/components/settings/settings-client";

async function SettingsLoader() {
  const [user, clerkUser] = await Promise.all([
    requireAuthenticatedUser(),
    currentUser(),
  ]);

  const stats = await getUserSettingsStats(user.id);

  const accountName =
    clerkUser?.fullName?.trim() ||
    clerkUser?.firstName?.trim() ||
    "Signed-in user";
  const primaryEmail = clerkUser?.primaryEmailAddress?.emailAddress ?? null;
  const linkedGoogleEmail =
    clerkUser?.externalAccounts.find((acc) => acc.provider === "google")
      ?.emailAddress ?? null;
  const hasPreviouslyConnected = Boolean(
    user.lastSyncedAt || user.lastHistoryId
  );

  return (
    <SettingsClient
      accountName={accountName}
      primaryEmail={primaryEmail}
      linkedGoogleEmail={linkedGoogleEmail}
      initialGmailConnected={user.gmailConnected}
      initialLastSyncedAt={
        user.lastSyncedAt ? user.lastSyncedAt.toISOString() : null
      }
      hasPreviouslyConnected={hasPreviouslyConnected}
      processedCount={stats.processedCount}
      needsReviewCount={stats.needsReviewCount}
      initialIsStudent={user.isStudent === true}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[720px] space-y-4">
          <div className="h-5 w-28 animate-pulse rounded bg-[#EFECE3]" />
          <div className="h-8 w-40 animate-pulse rounded bg-[#EFECE3]" />
          <div className="h-28 animate-pulse rounded-xl bg-[#F8F5EE]" />
          <div className="h-56 animate-pulse rounded-xl bg-[#F8F5EE]" />
        </div>
      }
    >
      <SettingsLoader />
    </Suspense>
  );
}
