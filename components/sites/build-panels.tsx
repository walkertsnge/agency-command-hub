"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { generateBrief, saveDesignNotes } from "@/lib/sites/actions";

const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

/** The Claude build brief, assembled from the intake. It is copied into Claude by hand: nothing is sent anywhere. */
export function BriefPanel({ siteId, brief, generatedAt }: { siteId: string; brief: string | null; generatedAt: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [text, setText] = useState(brief);

  function generate() {
    start(async () => {
      const res = await generateBrief(siteId);
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      setText(res.data.brief);
      toast({ tone: "ok", title: "Build brief generated", body: "Copy it into Claude to start the build." });
      router.refresh();
    });
  }

  async function copy() {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    toast({ tone: "ok", title: "Brief copied" });
  }

  return (
    <section aria-labelledby="brief-h" className="rounded-xs border border-line p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="brief-h" className="text-[16px] text-ink">
            Claude build brief
          </h2>
          <p className="text-[12px] text-ink-dim">{generatedAt ? `Generated ${stamp(generatedAt)}` : "Assembled from the intake answers, photos and logo colours."}</p>
        </div>
        <div className="flex gap-2">
          {text ? (
            <Button size="sm" onClick={copy}>
              Copy
            </Button>
          ) : null}
          <Button size="sm" variant="primary" loading={pending} onClick={generate}>
            {text ? "Regenerate" : "Generate build brief"}
          </Button>
        </div>
      </div>
      {text ? (
        <pre data-testid="brief" className="max-h-[520px] overflow-auto rounded-xs bg-surface p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-ink">
          {text}
        </pre>
      ) : (
        <p className="text-[14px] text-ink-dim">No brief yet.</p>
      )}
    </section>
  );
}

export function DesignNotes({ siteId, decision, notes }: { siteId: string; decision: string | null; notes: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await saveDesignNotes({ siteId, decision: String(fd.get("decision") ?? ""), notes: String(fd.get("notes") ?? "") });
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      toast({ tone: "ok", title: "Design notes saved" });
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="design-h" className="rounded-xs border border-line p-4">
      <h2 id="design-h" className="mb-3 text-[16px] text-ink">
        Design notes
      </h2>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Input
          label="One deliberate design decision"
          name="decision"
          maxLength={500}
          defaultValue={decision ?? ""}
          hint="The one choice that makes this site theirs, e.g. “Pool-blue band behind every phone number”."
        />
        <Textarea label="Notes" name="notes" rows={5} maxLength={4000} defaultValue={notes ?? ""} />
        <div>
          <Button type="submit" size="sm" loading={pending}>
            Save notes
          </Button>
        </div>
      </form>
    </section>
  );
}
