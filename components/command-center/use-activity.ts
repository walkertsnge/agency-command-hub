"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { frame } from "./engine-store";

export type LiveActivity = { id: string; kind: string; payload: unknown; actor: string | null; at: string; clientId: string | null; clientName: string | null };

/** The last activity rows, newest first: seeded from the server, extended live. Read by the ticker. */
function createActivityStore() {
  let rows: LiveActivity[] = [];
  const seen = new Set<string>();
  const listeners = new Set<() => void>();
  return {
    get: () => rows,
    seed(initial: LiveActivity[]) {
      if (rows.length) return;
      rows = initial;
      initial.forEach((r) => seen.add(r.id));
    },
    /** Adds rows not seen before; returns the new ones. */
    add(incoming: LiveActivity[]) {
      const fresh = incoming.filter((r) => !seen.has(r.id));
      if (!fresh.length) return fresh;
      fresh.forEach((r) => seen.add(r.id));
      rows = [...fresh.sort((a, b) => b.at.localeCompare(a.at)), ...rows].slice(0, 8);
      listeners.forEach((l) => l());
      return fresh;
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

export const activityStore = createActivityStore();

export function useActivityRows() {
  return useSyncExternalStore(activityStore.subscribe, activityStore.get, activityStore.get);
}

const POLL_MS = 60_000;

/**
 * Pulse (A7): a new activity row fires one shockwave from the orb, and its client's node flashes. Rows arrive
 * through Supabase Realtime (activity INSERT). Until Realtime has delivered a row, the page also polls every
 * 60 s while the tab is visible, so a project without Realtime configured still pulses.
 */
export function useActivityPulse(initial: LiveActivity[], clientNames: Record<string, string>) {
  useEffect(() => {
    activityStore.seed(initial);
  }, [initial]);

  useEffect(() => {
    const supabase = createClient();
    let realtimeLive = false;
    let latest = activityStore.get()[0]?.at ?? new Date().toISOString();

    const take = (rows: { id: string; kind: string; payload: unknown; actor: string | null; at: string; client_id: string | null }[]) => {
      const fresh = activityStore.add(rows.map((r) => ({ id: r.id, kind: r.kind, payload: r.payload, actor: r.actor, at: r.at, clientId: r.client_id, clientName: r.client_id ? (clientNames[r.client_id] ?? null) : null })));
      for (const r of fresh) {
        frame.pulses.push(r.clientId);
        if (r.at > latest) latest = r.at;
      }
    };

    const channel = supabase
      .channel("engine-activity")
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
  }, [clientNames]);
}
