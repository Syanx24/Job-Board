"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center p-6">
      <div className="max-w-md space-y-4 rounded-xl border border-rose-200 bg-white p-6 text-center shadow-xs">
        <h2 className="text-lg font-semibold">Unable to load dashboard</h2>
        <p className="text-sm text-zinc-600">
          {error.message || "An unexpected error occurred while loading your board."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex h-9 items-center justify-center rounded-md bg-zinc-900 px-4 text-sm font-medium text-zinc-50 hover:bg-zinc-800"
        >
          Retry
        </button>
      </div>
    </div>
  );
}
