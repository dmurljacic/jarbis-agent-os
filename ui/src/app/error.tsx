"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8">
      <h2 className="text-2xl font-semibold text-rose-900">Something went wrong</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-rose-800">
        Jarbis hit an unexpected error while loading this page. You can retry the request, and the local JSON data should remain untouched.
      </p>
      <div className="mt-5">
        <Button onClick={reset}>Try again</Button>
      </div>
    </div>
  );
}
