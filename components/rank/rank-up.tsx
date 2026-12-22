"use client";

import { EASE } from "@/lib/motion";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatEur } from "@/lib/format";
import { rankName, type Rank } from "@/lib/ranks";
import { RankBadge } from "./badge";

const SEEN = "rank.seen";

/**
 * The moment a new rank is reached: the badge fills the screen once on each device, then the core flares. `id` is
 * the rank_history row, so reaching a rank again after losing it counts as a new moment.
 */
export function RankUp({ id, rank, next, remember = true }: { id: string; rank: Rank; next: Rank | null; /** Off in the styleguide, where it can be replayed. */ remember?: boolean }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion() ?? false;

  useEffect(() => {
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(SEEN);
    } catch {}
    if (remember && seen === id) return;
    const t = window.setTimeout(() => setOpen(true), 600);
    return () => window.clearTimeout(t);
  }, [id, remember]);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  function close() {
    try {
      if (remember) localStorage.setItem(SEEN, id);
    } catch {}
    dialog.current?.close();
    setOpen(false);
    if (!reduced) window.dispatchEvent(new CustomEvent("engine:ignition", { detail: `${rankName(rank)} reached` }));
  }

  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="rank-up-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-bg-deep/90 p-6 text-center text-ink backdrop-blur-md"
    >
      <div className="flex min-h-full flex-col items-center justify-center">
        <motion.div initial={reduced ? false : { opacity: 0, scale: 0.55, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
          <RankBadge position={rank.position} size={420} priority className="h-auto w-[min(420px,80vw)]" />
        </motion.div>
        <motion.div initial={reduced ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduced ? 0 : 0.45, duration: 0.5, ease: EASE }}>
          <p className="label">New rank</p>
          <h2 id="rank-up-title" className="mt-2 text-hero leading-none font-medium tracking-[-0.02em]">
            You reached {rankName(rank)}
          </h2>
          <p className="tabular mt-4 text-ink-dim">
            <span className="text-gold">{formatEur(rank.mrr_cents)}</span> a month.
            {next ? (
              <>
                {" "}
                Next: {rankName(next)} at {formatEur(next.mrr_cents)}.
              </>
            ) : (
              " There is nothing above this."
            )}
          </p>
          <Button variant="primary" size="lg" className="mt-8" onClick={close} autoFocus>
            Continue
          </Button>
        </motion.div>
      </div>
    </dialog>
  );
}
