"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-4xl">⚠️</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900">
        Something went wrong
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        We couldn&apos;t load this page. This is usually a temporary connection
        issue with the database.
      </p>
      <button
        onClick={reset}
        className="mt-6 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        Try again
      </button>
    </div>
  );
}
