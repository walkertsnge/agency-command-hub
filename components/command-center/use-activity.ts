"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { frame } from "./engine-store";

export type LiveActivity = { id: string; kind: string; payload: unknown; actor: string | null; at: string; clientId: string | null; clientName: string | null };

const SHOWN = 8;
const NONE: LiveActivity[] = [];

/**
 * Only the rows that arrived while the page was open. The rows the page was rendered with stay in its props:
 * this module is shared between requests on the server, so anything kept here would show up on someone else's page.
 */
function createLiveStore() {
  let rows = NONE;
  const listeners = new Set<() => void>();
  return {
    get: () => rows,
    /** Adds rows not seen before; returns the new ones. */
    add(incoming: LiveActivity[]) {
      const fresh = incoming.filter((r) => !rows.some((x) => x.id === r.id));
      if (!fresh.length) return fresh;
      rows = [...fresh, ...rows].sort((x, y) => y.at.localeCompare(x.at)).slice(0, SHOWN);
      listeners.forEach((l) => l());
      return fresh;
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

const live = createLiveStore();

/** The last activity rows, newest first: this page's own, plus what arrived since. Read by the ticker. */
export function useActivityRows(initial: LiveActivity[]) {
  const arrived = useSyncExternalStore(live.subscribe, live.get, () => NONE);
  if (!arrived.length) return initial;
  const known = new Set(initial.map((r) => r.id));
  return [...arrived.filter((r) => !known.has(r.id)), ...initial].sort((x, y) => y.at.localeCompare(x.at)).slice(0, SHOWN);
}

const POLL_MS = 60_000;

/**
 * Pulse (A7): a new activity row fires one shockwave from the orb, and its client's node flashes. Rows arrive
 * through Supabase Realtime (activity INSERT). Until Realtime has delivered a row, the page also polls every
 * 60 s while the tab is visible, so a project without Realtime configured still pulses.
 */
export function useActivityPulse(initial: LiveActivity[], clientNames: Record<string, string>) {
  useEffect(() => {
    const supabase = createClient();
    let realtimeLive = false;
    const known = new Set(initial.map((r) => r.id));
    let latest = initial[0]?.at ?? new Date().toISOString();

    const take = (rows: { id: string; kind: string; payload: unknown; actor: string | null; at: string; client_id: string | null }[]) => {
      const fresh = live.add(rows.filter((r) => !known.has(r.id)).map((r) => ({ id: r.id, kind: r.kind, payload: r.payload, actor: r.actor, at: r.at, clientId: r.client_id, clientName: r.client_id ? (clientNames[r.client_id] ?? null) : null })));
      for (const r of fresh) {
        frame.pulses.push(r.clientId);
        if (r.at > latest) latest = r.at;
      }
    };

    // A name of its own each time: the same name would hand back the previous channel while it is still closing.
    const channel = supabase
      .channel(`engine-activity:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity" }, (msg) => {
        realtimeLive = true;
        take([msg.new as Parameters<typeof take>[0][number]]);
      })
      .subscribe();

    let timer = 0;
    const poll = async () => {
      if (document.hidden || realtimeLive) return;
      const { data } = await supabase.from("activity").select("id, kind, payload, actor, at, client_id").gt("at", latest).order("at").limit(20);
      if (data?.length) take(data);
    };
    const schedule = () => {
      window.clearInterval(timer);
      if (!document.hidden) timer = window.setInterval(poll, POLL_MS);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", schedule);
      void supabase.removeChannel(channel);
    };
  }, [initial, clientNames]);
}
