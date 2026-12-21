import { afterEach, describe, expect, it, vi } from "vitest";
import { describeError, isNoise, sendErrorReport } from "@/lib/errors";

describe("error reports", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads message, digest and a short stack from anything thrown", () => {
    const e = Object.assign(new Error("boom"), { digest: "123" });
    expect(describeError(e)).toMatchObject({ message: "boom", digest: "123" });
    expect(describeError(e).detail?.split("\n").length).toBeLessThanOrEqual(8);
    expect(describeError("plain")).toEqual({ message: "plain", digest: null, detail: null });
    expect(describeError({ code: 1 }).message).toBe('{"code":1}');
  });

  it("posts to the database function with the public key only, and never throws", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_test");
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    await expect(sendErrorReport({ source: "server", path: "/clients", message: "x".repeat(900) }, fetcher)).resolves.toBe(true);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://x.supabase.co/rest/v1/rpc/log_app_error");
    expect((init.headers as Record<string, string>).apikey).toBe("sb_publishable_test");
    expect(JSON.parse(String(init.body)).p_message).toHaveLength(500);

    const failing = vi.fn(async () => { throw new Error("offline"); });
    await expect(sendErrorReport({ source: "browser", path: null, message: "x" }, failing)).resolves.toBe(false);
  });

  it("ignores browser noise", () => {
    expect(isNoise("ResizeObserver loop completed with undelivered notifications.")).toBe(true);
    expect(isNoise("Script error.")).toBe(true);
    expect(isNoise("Cannot read properties of undefined")).toBe(false);
  });
});
