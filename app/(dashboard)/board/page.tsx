import { Suspense } from "react";
import { requireAuthenticatedUser } from "@/lib/db/auth";
import { getApplicationsWithConfidence } from "@/lib/db/queries";
import { APPLICATION_STATUSES } from "@/lib/status";
import { KanbanBoard } from "@/components/board/kanban-board";

async function BoardDataLoader() {
  const user = await requireAuthenticatedUser();
  const applications = await getApplicationsWithConfidence(user.id);

  return (
    <KanbanBoard
      initialApplications={applications}
      initialGmailConnected={user.gmailConnected}
      initialLastSyncedAt={
        user.lastSyncedAt ? user.lastSyncedAt.toISOString() : null
      }
      initialIsStudent={user.isStudent}
    />
  );
}

function BoardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-12 w-64 animate-pulse rounded-xl bg-[#EFECE3]" />
      <div className="w-full overflow-hidden rounded-3xl border border-[#EFECE3] bg-[#FAF7F0]/60 p-2.5">
        <div className="w-full overflow-x-auto p-1">
          <div className="grid min-h-[440px] min-w-[1040px] grid-cols-6 gap-3.5">
            {APPLICATION_STATUSES.filter((s) => s !== "campus_drive").map(
              (status) => (
                <div
                  key={status}
                  className="h-[440px] animate-pulse rounded-2xl bg-[#EFECE3]/60"
                />
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function BoardPage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <BoardDataLoader />
    </Suspense>
  );
}
