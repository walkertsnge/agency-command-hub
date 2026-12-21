// Error reporting for the hub's own error log (public.app_errors). No third-party service: reports go to
// the log_app_error() database function with the public key, which trims, masks tokens and caps volume.

export type ErrorSource = "server" | "browser";

export type ErrorReport = {
  source: ErrorSource;
  path: string | null;
  message: string;
  digest?: string | null;
  detail?: string | null;
};

/** Message, digest and a short stack from whatever was thrown. */
export function describeError(err: unknown): { message: string; digest: string | null; detail: string | null } {
  if (err instanceof Error) {
    const digest = "digest" in err && err.digest != null ? String(err.digest) : null;
    return { message: err.message || err.name, digest, detail: err.stack ? err.stack.split("\n").slice(0, 8).join("\n") : null };
  }
  if (typeof err === "string") return { message: err, digest: null, detail: null };
  try {
    return { message: JSON.stringify(err) ?? String(err), digest: null, detail: null };
  } catch {
    return { message: String(err), digest: null, detail: null };
  }
}

/** Sends one report. Never throws: a broken error log must not break the page. */
export async function sendErrorReport(report: ErrorReport, fetcher: typeof fetch = fetch): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return false;
  try {
    const res = await fetcher(`${url}/rest/v1/rpc/log_app_error`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        p_source: report.source,
        p_path: report.path,
        p_message: report.message.slice(0, 500),
        p_digest: report.digest ?? null,
        p_detail: report.detail?.slice(0, 2000) ?? null,
      }),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Browser noise that says nothing about the hub. */
export function isNoise(message: string, filename?: string | null): boolean {
  if (/ResizeObserver loop|Script error\.?$|NEXT_REDIRECT|NEXT_NOT_FOUND|AbortError|The user aborted a request/i.test(message)) return true;
  if (filename && typeof location !== "undefined" && !filename.startsWith(location.origin)) return true; // extensions, injected scripts
  return false;
}
