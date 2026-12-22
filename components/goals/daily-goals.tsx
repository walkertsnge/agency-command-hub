"use client";

import { useState, useTransition } from "react";
import { GoalCheck } from "@/components/command-center/bento/islands";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { addDailyGoal, removeDailyGoal, saveWeeklyReview } from "@/lib/goals-actions";

export type Goal = { id: string; text: string; done: boolean };

/** Today's goals: yours to tick, add and remove; your partner's to read. */
export function DailyGoals({ mine, others }: { mine: Goal[]; others: { name: string; goals: Goal[] }[] }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <div className="flex flex-col gap-6">
      <ul aria-label="Your goals today" className="flex flex-col">
        {mine.map((g) => (
          <li key={g.id} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <GoalCheck id={g.id} text={g.text} done={g.done} />
            </div>
            <button
              type="button"
              disabled={pending}
              aria-label={`Remove goal: ${g.text}`}
              onClick={() =>
                start(async () => {
                  const res = await removeDailyGoal(g.id).catch(() => ({ ok: false as const, error: "Could not remove the goal." }));
                  if (!res.ok) toast({ tone: "danger", title: res.error });
                })
              }
              className="grid size-8 shrink-0 place-items-center rounded-xs text-ink-dim hover:bg-amber-soft hover:text-ink pointer-coarse:size-11"
            >
              <svg aria-hidden viewBox="0 0 10 10" className="size-2">
                <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            </button>
          </li>
        ))}
        {mine.length === 0 ? <li className="text-[14px] text-ink-dim">No goals for today. Add one below.</li> : null}
      </ul>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await addDailyGoal(text).catch(() => ({ ok: false as const, error: "Could not add the goal." }));
            if (res.ok) setText("");
            else toast({ tone: "danger", title: res.error });
          });
        }}
      >
        <Input label="Add a goal for today" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} className="flex-1" />
        <Button type="submit" loading={pending} disabled={!text.trim()}>
          Add
        </Button>
      </form>
      {others.map((o) => (
        <div key={o.name} className="border-t border-line pt-4">
          <h3 className="label mb-2">{o.name}</h3>
          {o.goals.length ? (
            <ul className="flex flex-col gap-2">
              {o.goals.map((g) => (
                <li key={g.id} className={g.done ? "text-[14px] text-ink-dim line-through" : "text-[14px] text-ink"}>
                  {g.text}
                  <span className="sr-only">{g.done ? " (done)" : " (open)"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-ink-dim">No goals today.</p>
          )}
        </div>
      ))}
    </div>
  );
}

/** The Friday review. `due` highlights it from Friday to Sunday while it is empty. */
export function WeeklyReview({ worked: w, change: c, due }: { worked: string; change: string; due: boolean }) {
  const [worked, setWorked] = useState(w);
  const [change, setChange] = useState(c);
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveWeeklyReview({ worked, change }).catch(() => ({ ok: false as const, error: "Could not save the review." }));
          toast(res.ok ? { tone: "ok", title: "Review saved" } : { tone: "danger", title: res.error });
        });
      }}
    >
      {due ? <p className="text-[14px] text-ink">The week is nearly over: five minutes to look back.</p> : null}
      <Textarea label="What worked?" rows={3} value={worked} onChange={(e) => setWorked(e.target.value)} maxLength={2000} />
      <Textarea label="What will you change next week?" rows={3} value={change} onChange={(e) => setChange(e.target.value)} maxLength={2000} />
      <Button type="submit" variant={due ? "primary" : "secondary"} loading={pending} className="self-start">
        Save review
      </Button>
    </form>
  );
}
