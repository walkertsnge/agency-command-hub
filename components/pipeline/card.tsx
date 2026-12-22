"use client";

import { GLIDE } from "@/lib/motion";
import { useDraggable } from "@dnd-kit/core";
import { motion } from "motion/react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { PipelineCard } from "@/lib/clients/queries";
import { formatEur } from "@/lib/format";
import { cadence, daysSince, isOverdue, VERTICAL_LABEL, type Vertical } from "@/lib/pipeline";

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

export function initials(name: string) {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** The card body, shared by the board and the drag overlay. */
export function CardBody({ card, onMove, dragHandle }: { card: PipelineCard; onMove?: () => void; dragHandle?: React.ReactNode }) {
  const overdue = isOverdue(card.next_action_due);
  const c = card.stage === "contacted" ? cadence(card.stage_changed_at, card.touches.length) : null;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/clients/${card.slug}`} className="min-w-0 rounded-xs text-[14px] font-medium text-ink hover:text-amber">
          {card.business_name}
        </Link>
        {dragHandle}
      </div>
      <p className="mt-0 text-[12px] text-ink-dim">
        {VERTICAL_LABEL[card.vertical as Vertical] ?? card.vertical}
        {card.town ? ` · ${card.town}` : ""}
      </p>
      <div className="mt-4 flex items-center justify-between gap-2 text-[12px]">
        <span className="tabular text-ink">
          {card.package ? `${formatEur(card.package.build_cents)} + ${formatEur(card.package.monthly_cents)}/mo` : <span className="text-ink-dim">No package</span>}
        </span>
        <span className="flex items-center gap-2">
          <span className="tabular rounded-xs border border-line-hi px-2 text-[12px] text-ink-dim" title={`Track ${card.track}`}>
            {card.track}
          </span>
          {card.holder ? (
            <span className="tabular grid size-5 place-items-center rounded-xs border border-line-hi text-[12px] text-ink-dim" title={`Relationship holder: ${card.holder.name}`}>
              {initials(card.holder.name)}
            </span>
          ) : null}
        </span>
      </div>

      {c ? (
        <div className="mt-4 flex items-center gap-2 text-[12px] text-ink-dim" title={card.touches.map((t) => shortDate(t)).join(", ") || "No touches yet"}>
          <span className="sr-only">{`${c.touches} of 3 follow-up touches`}</span>
          <span aria-hidden className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <span key={i} className={cn("size-2 rounded-xs border", i < c.touches ? "border-amber bg-amber" : "border-line-hi")} />
            ))}
          </span>
          <span aria-hidden className="tabular">{c.touches}/3</span>
          {c.shouldPark ? <span className="text-warn">Park this lead</span> : null}
        </div>
      ) : null}

      {card.next_action ? (
        <p className={cn("mt-2 text-[12px]", overdue ? "text-danger" : "text-ink-dim")}>
          {card.next_action}
          {card.next_action_due ? <span className="tabular">{` · ${shortDate(card.next_action_due)}`}</span> : null}
          {overdue ? <span className="sr-only"> (overdue)</span> : null}
        </p>
      ) : null}

      <div className="mt-4 flex items-center justify-between border-t border-line pt-2 text-[12px] text-ink-dim">
        <span className="tabular">{daysSince(card.stage_changed_at)}d in stage</span>
        {onMove ? (
          <button type="button" onClick={onMove} className="rounded-xs px-2 text-ink-dim hover:text-amber" aria-label={`Move ${card.business_name} to another stage`}>
            Move…
          </button>
        ) : null}
      </div>
    </>
  );
}

export function DraggableCard({ card, onMove, landed = false }: { card: PipelineCard; onMove: () => void; landed?: boolean }) {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id: card.id, data: { card } });
  return (
    // layoutId: after a move the card glides from its old column into the new one.
    <motion.article
      layoutId={card.id}
      transition={GLIDE}
      ref={setNodeRef}
      {...listeners}
      data-testid="pipeline-card"
      data-slug={card.slug}
      className={cn("panel panel-interactive relative bg-glass-solid p-4", isDragging && "opacity-30", landed && "card-landed")}
    >
      <CardBody
        card={card}
        onMove={onMove}
        dragHandle={
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            type="button"
            aria-label={`Drag ${card.business_name}`}
            className="grid size-6 shrink-0 cursor-grab touch-none place-items-center rounded-xs text-ink-dim hover:text-ink active:cursor-grabbing"
          >
            <svg aria-hidden viewBox="0 0 8 12" className="h-3 w-2">
              {[2, 6, 10].flatMap((y) => [2, 6].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1" fill="currentColor" />))}
            </svg>
          </button>
        }
      />
    </motion.article>
  );
}
