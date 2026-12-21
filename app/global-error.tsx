"use client";
import { useEffect } from "react";
import { describeError, sendErrorReport } from "@/lib/errors";

// Replaces the root layout when it fails, so it carries its own document and minimal styles.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { message, digest, detail } = describeError(error);
  useEffect(() => {
    if (!digest) void sendErrorReport({ source: "browser", path: location.pathname, message, detail });
  }, [digest, message, detail]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#050505", color: "#ececec", fontFamily: "system-ui, sans-serif" }}>
        <title>Something went wrong · Command Hub</title>
        <div role="alert" style={{ maxWidth: 440, padding: 32, border: "1px solid rgba(255,77,94,.4)", borderRadius: 12 }}>
          <p style={{ margin: 0, fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: "#ec8086" }}>Something went wrong</p>
          <h1 style={{ margin: "12px 0 8px", fontSize: 22, fontWeight: 500 }}>The hub could not load.</h1>
          <p style={{ margin: 0, fontSize: 14, color: "#9c9c9c" }}>Try again in a moment. The error has been recorded.</p>
          {digest ? <p style={{ fontSize: 12, color: "#9c9c9c", fontFamily: "monospace" }}>Reference {digest}</p> : null}
          <button onClick={() => retry()} style={{ marginTop: 16, height: 40, padding: "0 16px", borderRadius: 4, border: "1px solid #ececec", background: "rgba(255,255,255,.08)", color: "#ececec", fontSize: 14, cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
