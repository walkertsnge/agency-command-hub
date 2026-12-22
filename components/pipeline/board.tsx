"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoveStageDrawer, NEEDS_DETAILS, type PackageOption } from "@/components/clients/move-stage-drawer";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { moveStage } from "@/lib/clients/actions";
import type { PipelineCard } from "@/lib/clients/queries";
import { formatEur } from "@/lib/format";
import { STAGE_LABEL, STAGES, type Stage } from "@/lib/pipeline";
import { CardBody, DraggableCard } from "./card";

const WON: Stage[] = ["won", "building", "live"];

function Column({ stage, cards, onMove, landed }: { stage: Stage; cards: PipelineCard[]; onMove: (c: PipelineCard) => void; landed: string | null }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const value = cards.reduce((sum, c) => sum + (c.package?.build_cents ?? 0), 0);
  const quiet = stage === "parked" || stage === "lost";
  return (
    <section
      aria-labelledby={`col-${stage}`}
      data-testid={`column-${stage}`}
      className={cn("flex w-[272px] shrink-0 flex-col rounded-xl border bg-bg/60", isOver ? "border-amber" : "border-line", quiet && "opacity-80")}
    >
      <header className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-2">
        <h2 id={`col-${stage}`} className={cn("text-[14px] font-medium", WON.includes(stage) ? "text-amber" : "text-ink")}>
          {STAGE_LABEL[stage]}
          <span className="tabular ml-2 text-[12px] font-normal text-ink-dim">{cards.length}</span>
        </h2>
        {value > 0 ? <span className="tabular text-[12px] text-ink-dim" title="Sum of build fees in this column">{formatEur(value)}</span> : null}
      </header>
      <div ref={setNodeRef} className="flex min-h-32 flex-1 flex-col gap-2 p-2">
        {cards.map((c) => (
          <DraggableCard key={c.id} card={c} onMove={() => onMove(c)} landed={landed === c.id} />
        ))}
      </div>
    </section>
  );
}

export function PipelineBoard({ cards, packages }: { cards: PipelineCard[]; packages: PackageOption[] }) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [overrides, setOverrides] = useState<Record<string, Stage>>({});
  const [prevCards, setPrevCards] = useState(cards);
  const [dragging, setDragging] = useState<PipelineCard | null>(null);
  const [moving, setMoving] = useState<{ card: PipelineCard; to: Stage | null } | null>(null);
  const [landed, setLanded] = useState<string | null>(null);

  // Fresh server data replaces optimistic moves.
  if (cards !== prevCards) {
    setPrevCards(cards);
    setOverrides({});
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const stageOf = (c: PipelineCard) => overrides[c.id] ?? c.stage;
  const byId = new Map(cards.map((c) => [c.id, c]));

  function onDragStart(e: DragStartEvent) {
    setDragging(byId.get(String(e.active.id)) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const card = byId.get(String(e.active.id));
    const to = e.over?.id as Stage | undefined;
    if (!card || !to || to === stageOf(card)) return;

    const needsPackage = (to === "building" || to === "live") && !card.package;
    if (NEEDS_DETAILS.includes(to) || needsPackage) {
      setMoving({ card, to: needsPackage ? "won" : to });
      return;
    }
    setOverrides((o) => ({ ...o, [card.id]: to }));
    setLanded(card.id);
    window.setTimeout(() => setLanded((l) => (l === card.id ? null : l)), 800);
    startTransition(async () => {
      const res = await moveStage({ clientId: card.id, to });
      if (!res.ok) {
        setOverrides((o) => Object.fromEntries(Object.entries(o).filter(([id]) => id !== card.id)));
        toast({ tone: "danger", title: `Could not move ${card.business_name}`, body: res.error });
        return;
      }
      router.refresh();
    });
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${byId.get(String(active.id))?.business_name}.`,
    onDragOver: ({ active, over }) => (over ? `${byId.get(String(active.id))?.business_name} is over ${STAGE_LABEL[over.id as Stage]}.` : "Not over a stage."),
    onDragEnd: ({ active, over }) => (over ? `Dropped ${byId.get(String(active.id))?.business_name} in ${STAGE_LABEL[over.id as Stage]}.` : "Dropped outside the board."),
    onDragCancel: ({ active }) => `Cancelled. ${byId.get(String(active.id))?.business_name} stays where it was.`,
  };

  return (
    <>
      <DndContext
        id="pipeline-board"
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: "To move a client, press Space or Enter on its drag handle, use the arrow keys to choose a stage, then press Space or Enter again. Escape cancels." },
        }}
      >
        <motion.div layoutScroll className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8" data-testid="pipeline-board">
          <div className="flex gap-4">
            {STAGES.map((s) => (
              <Column key={s.id} stage={s.id} cards={cards.filter((c) => stageOf(c) === s.id)} onMove={(c) => setMoving({ card: c, to: null })} landed={landed} />
            ))}
          </div>
        </motion.div>
        <DragOverlay dropAnimation={null}>
          {dragging ? (
            <div className="panel w-[256px] border-amber bg-glass-2 p-4">
              <CardBody card={dragging} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <MoveStageDrawer
        client={moving ? { ...moving.card, package_id: moving.card.package?.id ?? null } : null}
        to={moving?.to}
        packages={packages}
        onClose={() => setMoving(null)}
      />
    </>
  );
}
