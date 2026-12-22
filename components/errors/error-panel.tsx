"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { describeError, sendErrorReport } from "@/lib/errors";

/**
 * What a page shows when it breaks. Server errors are already in the error log (instrumentation.ts) and
 * arrive here with only a digest, so only errors thrown in the browser are reported from here.
 */
export function ErrorPanel({ error, retry, home = true }: { error: unknown; retry: () => void; home?: boolean }) {
  const { message, digest, detail } = describeError(error);

  useEffect(() => {
    if (digest) return;
    void sendErrorReport({ source: "browser", path: location.pathname, message, detail });
  }, [digest, message, detail]);

  return (
    <div role="alert" className="mx-auto my-16 flex max-w-lg flex-col items-start gap-4 rounded-lg border border-danger/40 bg-glass-solid px-6 py-8">
      <p className="label text-danger">Something went wrong</p>
      <h1 className="text-[24px] font-medium text-ink">This page could not load.</h1>
      <p className="text-[14px] text-ink-dim">
        Nothing you entered was lost. Try again; if it keeps happening, the error is recorded under Settings → Health.
      </p>
      {digest ? <p className="tabular text-[12px] text-ink-faint">Reference {digest}</p> : null}
      <div className="mt-2 flex gap-2">
        <Button variant="primary" onClick={() => retry()}>Try again</Button>
        {home ? (
          <Link href="/" className="inline-flex h-10 items-center rounded-xs border border-glass-edge-hi px-4 text-[14px] text-ink hover:border-amber/50">
            Command Center
          </Link>
        ) : null}
      </div>
    </div>
  );
}
