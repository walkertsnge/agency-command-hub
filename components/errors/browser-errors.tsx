"use client";
import { useEffect } from "react";
import { describeError, isNoise, sendErrorReport } from "@/lib/errors";

const MAX_PER_PAGE_LOAD = 5;

/** Reports errors that escape React (event handlers, timers, promises) to the error log. */
export function BrowserErrors() {
  useEffect(() => {
    let sent = 0;
    const seen = new Set<string>();
    const report = (err: unknown, filename?: string | null) => {
      const { message, detail } = describeError(err);
      if (sent >= MAX_PER_PAGE_LOAD || seen.has(message) || isNoise(message, filename)) return;
      sent += 1;
      seen.add(message);
      void sendErrorReport({ source: "browser", path: location.pathname, message, detail });
    };
    const onError = (e: ErrorEvent) => report(e.error ?? e.message, e.filename);
    const onRejection = (e: PromiseRejectionEvent) => report(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
