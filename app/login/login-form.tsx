"use client";

import { useActionState } from "react";
import { sendMagicLink, type LoginState } from "./actions";

const initial: LoginState = { status: "idle" };

export function LoginForm() {
  const [state, action, pending] = useActionState(sendMagicLink, initial);

  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <label htmlFor="email" className="text-[12px] text-ink-dim">
        Work email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        required
        className="h-11 rounded-xs border border-line-hi bg-bg-deep/40 px-3 text-ink placeholder:text-ink-dim focus:border-amber focus:outline-none"
        placeholder="you@agency.es"
      />
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-xs border border-amber bg-amber-soft font-medium text-amber transition-colors hover:bg-amber/25 disabled:opacity-50"
      >
        {pending ? "Sending…" : "Send magic link"}
      </button>
      <p role="status" aria-live="polite" className={state.status === "error" ? "text-[13px] text-danger" : "text-[13px] text-ink-dim"}>
        {state.message ?? " "}
      </p>
    </form>
  );
}
