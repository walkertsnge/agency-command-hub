"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/clients/constants";
import { openFile, registerDocument } from "@/lib/clients/files";
import { safeFileName } from "@/lib/images";
import { updateChecklistItem } from "@/lib/sites/actions";
import { createClient } from "@/lib/supabase/client";

export type ChecklistItemView = {
  id: string;
  stage_no: number;
  key: string;
  label: string;
  requires_evidence: boolean;
  recurring: boolean;
  done: boolean;
  done_by: string | null;
  done_at: string | null;
  assignee: string | null;
  evidence_document_id: string | null;
  evidence_url: string | null;
};
export type EvidenceDoc = { id: string; title: string; category: DocumentCategory };

const GROUP_LABEL: Record<string, string> = { build: "Build", ship: "Ship", keep: "Keep" };
const DEFAULT_CATEGORY: Record<string, DocumentCategory> = {
  "intake.interview": "interview_recording",
  "signoff.written": "written_approval",
  "domain.mx": "dns_snapshot",
};
const MAX_BYTES = 100 * 1024 * 1024;

const when = (iso: string) => new Date(iso).toLocaleDateString("en-IE", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

export function Checklist({
  clientId,
  items,
  stages,
  documents,
  members,
}: {
  clientId: string;
  items: ChecklistItemView[];
  stages: Record<number, { title: string; group: string }>;
  documents: EvidenceDoc[];
  members: { id: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(items, (list, patch: { id: string } & Partial<ChecklistItemView>) =>
    list.map((i) => (i.id === patch.id ? { ...i, ...patch } : i)),
  );
  const [evidenceFor, setEvidenceFor] = useState<ChecklistItemView | null>(null);
  const names = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const docTitle = Object.fromEntries(documents.map((d) => [d.id, d.title]));
  const signedOff = optimistic.some((i) => i.key === "signoff.written" && i.done);

  function save(item: ChecklistItemView, patch: Parameters<typeof updateChecklistItem>[0]) {
    start(async () => {
      setOptimistic({ id: item.id, ...(patch.done !== undefined ? { done: patch.done } : {}), ...(patch.assignee !== undefined ? { assignee: patch.assignee } : {}) });
      const res = await updateChecklistItem(patch);
      if (!res.ok) toast({ tone: "danger", title: res.error });
      router.refresh();
    });
  }

  function toggle(item: ChecklistItemView) {
    const done = !item.done;
    if (done && item.requires_evidence && !item.evidence_document_id) return setEvidenceFor(item);
    save(item, { itemId: item.id, done });
  }

  const byStage = new Map<number, ChecklistItemView[]>();
  for (const i of optimistic) byStage.set(i.stage_no, [...(byStage.get(i.stage_no) ?? []), i]);
  let lastGroup = "";

  return (
    <div className="flex flex-col gap-6" data-testid="checklist">
      {[...byStage.entries()].map(([stageNo, list]) => {
        const stage = stages[stageNo] ?? { title: `Stage ${stageNo}`, group: "" };
        const showGroup = stage.group !== lastGroup;
        lastGroup = stage.group;
        const doneCount = list.filter((i) => i.done).length;
        const locked = stageNo === 7 && !signedOff;
        return (
          <section key={stageNo} aria-labelledby={`stage-${stageNo}`}>
            {showGroup && stage.group ? <p className="label mb-3 text-signal">{GROUP_LABEL[stage.group] ?? stage.group}</p> : null}
            <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-line pb-2">
              <h3 id={`stage-${stageNo}`} className="text-[15px] text-ink">
                <span className="tabular mr-2 text-ink-dim">{String(stageNo).padStart(2, "0")}</span>
                {stage.title}
              </h3>
              <span className="tabular text-[12px] text-ink-dim">
                {list.every((i) => i.recurring) ? "Ongoing" : `${doneCount}/${list.length}`}
              </span>
            </div>
            {locked ? <p className="mb-2 text-[13px] text-warn">Locked until the written sign-off in stage 4 is ticked with its evidence.</p> : null}
            <ul className="flex flex-col">
              {list.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2" data-testid={`check-${item.key}`}>
                  <input
                    type="checkbox"
                    id={`ci-${item.id}`}
                    checked={item.done}
                    disabled={locked && !item.done}
                    onChange={() => toggle(item)}
                    className="mt-0.5 size-5 shrink-0 accent-signal disabled:cursor-not-allowed"
                    aria-describedby={item.requires_evidence ? `ev-${item.id}` : undefined}
                  />
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`ci-${item.id}`} className={cn("text-[14px]", item.done ? "text-ink-dim line-through decoration-line-hi" : "text-ink")}>
                      {item.label}
                    </label>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-ink-dim">
                      {item.requires_evidence ? (
                        <span id={`ev-${item.id}`}>
                          {item.evidence_document_id ? (
                            <button type="button" className="text-signal underline-offset-2 hover:underline" onClick={async () => {
                              const res = await openFile("document", item.evidence_document_id!);
                              if (res.ok) window.open(res.data.url, "_blank", "noopener,noreferrer");
                              else toast({ tone: "danger", title: res.error });
                            }}>
                              Evidence: {docTitle[item.evidence_document_id] ?? "file"}
                            </button>
                          ) : (
                            <button type="button" className="text-warn underline-offset-2 hover:underline" onClick={() => setEvidenceFor(item)}>
                              Evidence required: attach a file
                            </button>
                          )}
                        </span>
                      ) : null}
                      {item.done && item.done_at ? <span>{`Done by ${item.done_by ? (names[item.done_by] ?? "someone") : "someone"} · ${when(item.done_at)}`}</span> : null}
                    </div>
                  </div>
                  <label className="sr-only" htmlFor={`as-${item.id}`}>
                    Assignee for {item.label}
                  </label>
                  <select
                    id={`as-${item.id}`}
                    value={item.assignee ?? ""}
                    onChange={(e) => save(item, { itemId: item.id, done: item.done, assignee: e.target.value || null })}
                    className="h-8 rounded-xs border border-line bg-bg px-2 text-[12px] text-ink-dim focus:border-signal focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {evidenceFor ? (
        <EvidenceDrawer
          clientId={clientId}
          item={evidenceFor}
          documents={documents}
          onClose={() => setEvidenceFor(null)}
          onAttached={(documentId) => {
            const item = evidenceFor;
            setEvidenceFor(null);
            save(item, { itemId: item.id, done: true, evidenceDocumentId: documentId });
          }}
        />
      ) : null}
    </div>
  );
}

function EvidenceDrawer({
  clientId,
  item,
  documents,
  onClose,
  onAttached,
}: {
  clientId: string;
  item: ChecklistItemView;
  documents: EvidenceDoc[];
  onClose: () => void;
  onAttached: (documentId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const category = DEFAULT_CATEGORY[item.key] ?? "other";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const existing = String(fd.get("existing") ?? "");
    if (existing) return onAttached(existing);
    const file = fd.get("file") as File | null;
    if (!file || file.size === 0) return setError("Choose a file, or pick one already uploaded.");
    if (file.size > MAX_BYTES) return setError("Files can be up to 100 MB.");
    setBusy(true);
    setError(null);
    try {
      const path = `${clientId}/documents/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const { error: upErr } = await createClient().storage.from("client-files").upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw new Error(upErr.message);
      const title = String(fd.get("title") ?? "").trim() || file.name;
      const res = await registerDocument({ clientId, path, title, category: String(fd.get("category")) as DocumentCategory, size: file.size, mime: file.type || undefined });
      if (!res.ok) throw new Error(res.error);
      onAttached(res.data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
      setBusy(false);
    }
  }

  return (
    <Drawer open onClose={onClose} title="Attach evidence" description={item.label}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {documents.length ? (
          <Select
            label="Already uploaded"
            name="existing"
            defaultValue=""
            options={[{ value: "", label: "None: upload a new file below" }, ...documents.map((d) => ({ value: d.id, label: d.title }))]}
          />
        ) : null}
        <Input label="New file" name="file" type="file" data-testid="evidence-file" />
        <Input label="Title" name="title" maxLength={200} placeholder="Defaults to the file name" />
        <Select label="Category" name="category" defaultValue={category} options={DOCUMENT_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={busy}>
          Attach and tick
        </Button>
      </form>
    </Drawer>
  );
}
