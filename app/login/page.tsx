import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getProfile()) redirect("/");
  const { error } = await searchParams;

  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <section className="w-full max-w-sm border border-line bg-surface p-8">
        <p className="tabular text-[12px] tracking-wide text-ink-faint">AGENCY / COMMAND HUB</p>
        <h1 className="mt-3 text-2xl text-ink">Sign in</h1>
        <p className="mt-1 mb-6 text-ink-dim">Team members only. We email you a one-time link.</p>
        {error ? (
          <p role="alert" className="mb-4 border-l-2 border-danger pl-3 text-[13px] text-danger">
            That link has expired or was already used. Request a new one.
          </p>
        ) : null}
        <LoginForm />
      </section>
    </main>
  );
}
