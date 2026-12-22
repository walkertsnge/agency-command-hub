import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile, wasRemoved } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getProfile()) redirect("/");
  const { error } = await searchParams;
  const removed = await wasRemoved();

  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div aria-hidden className="login-backdrop pointer-events-none fixed inset-0 -z-[3]" />
      <section className="glass w-full max-w-sm p-8">
        <p className="label flex items-center gap-2"><span aria-hidden className="size-2 rounded-xs bg-ink" />Command Hub</p>
        <h1 className="mt-4 text-[32px] font-semibold tracking-[-0.02em] text-ink">Sign in</h1>
        <p className="mt-2 mb-6 text-ink-dim">Team members only. We email you a one-time link.</p>
        {removed ? (
          <p role="alert" className="mb-4 rounded-xs border border-line-hi bg-transparent px-4 py-2 text-[14px] text-warn">
            Your access to the hub was removed. Ask the owner if you need it back.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mb-4 rounded-xs border border-line-hi bg-transparent px-4 py-2 text-[14px] text-danger">
            That link has expired or was already used. Request a new one.
          </p>
        ) : null}
        <LoginForm />
      </section>
    </main>
  );
}
