"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input, Select } from "@/components/ui/field";
import { Table, TBody, Td, TEmpty, Th, THead, Tr } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/clients/constants";
import { openFile, registerDocument } from "@/lib/clients/files";
import { safeFileName } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

export type DocumentView = {
  id: string;
  category: DocumentCategory;
  title: string;
  size_bytes: number | null;
  uploaded_by: string | null;
  uploaded_at: string;
};

const LABEL = Object.fromEntries(DOCUMENT_CATEGORIES.map((c) => [c.id, c.label])) as Record<DocumentCategory, string>;
const MAX_BYTES = 100 * 1024 * 1024;

function size(bytes: number | null) {
  if (bytes == null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function Documents({ clientId, documents, names }: { clientId: string; documents: DocumentView[]; names: Record<string, string> }) {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<string>("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = filter ? documents.filter((d) => d.category === filter) : documents;

  async function openDoc(id: string) {
    const res = await openFile("document", id);
    if (!res.ok) return toast({ tone: "danger", title: res.error });
    window.open(res.data.url, "_blank", "noopener,noreferrer");
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file") as File | null;
    const category = String(fd.get("category")) as DocumentCategory;
    const title = String(fd.get("title") ?? "").trim() || file?.name || "";
    setError(null);
    if (!file || file.size === 0) return setError("Choose a file.");
    if (file.size > MAX_BYTES) return setError("Files can be up to 100 MB.");
    setBusy(true);
    try {
      const path = `${clientId}/documents/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const { error: upErr } = await createClient().storage.from("client-files").upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw new Error(upErr.message);
      const res = await registerDocument({ clientId, path, title, category, size: file.size, mime: file.type || undefined });
      if (!res.ok) throw new Error(res.error);
      toast({ tone: "ok", title: `${title} uploaded` });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select label="Category" className="w-64" value={filter} onChange={(e) => setFilter(e.target.value)} options={[{ value: "", label: "All categories" }, ...DOCUMENT_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))]} />
        <Button variant="primary" className="ml-auto" onClick={() => setOpen(true)}>
          Upload file
        </Button>
      </div>
      <Table caption="Documents and evidence">
        <THead>
          <Tr>
            <Th>Title</Th>
            <Th>Category</Th>
            <Th>Uploaded by</Th>
            <Th>When</Th>
            <Th numeric>Size</Th>
            <Th>
              <span className="sr-only">Open</span>
            </Th>
          </Tr>
        </THead>
        <TBody>
          {rows.length === 0 ? <TEmpty colSpan={6}>{documents.length ? "Nothing in this category." : "No files yet."}</TEmpty> : null}
          {rows.map((d) => (
            <Tr key={d.id} interactive>
              <Td className="text-ink">{d.title}</Td>
              <Td className="text-ink-dim">{LABEL[d.category]}</Td>
              <Td className="text-ink-dim">{d.uploaded_by ? (names[d.uploaded_by] ?? "Someone") : "The client (intake)"}</Td>
              <Td className="tabular text-ink-dim">{new Date(d.uploaded_at).toLocaleString("en-IE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}</Td>
              <Td numeric className="text-ink-dim">{size(d.size_bytes)}</Td>
              <Td className="text-right">
                <Button size="sm" variant="ghost" onClick={() => openDoc(d.id)} aria-label={`Open ${d.title}`}>
                  Open
                </Button>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <p className="mt-3 text-[12px] text-ink-dim">Files are private. Each open creates a link that works for 60 seconds.</p>

      {open ? (
        <Drawer open onClose={() => setOpen(false)} title="Upload file" description="Recordings, sign-offs, contracts, facturas, DNS snapshots. Up to 100 MB.">
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Select label="Category" name="category" defaultValue="written_approval" options={DOCUMENT_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
            <Input label="Title" name="title" maxLength={200} hint="Leave empty to use the file name." />
            <label className="flex flex-col gap-1.5">
              <span className="label">File</span>
              <input type="file" name="file" required data-testid="document-file" className="text-[14px] text-ink-dim file:mr-3 file:h-9 file:rounded-xs file:border file:border-line-hi file:bg-surface-2 file:px-3 file:text-ink" />
            </label>
            {error ? (
              <p role="alert" className="text-[14px] text-danger">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="primary" loading={busy}>
              Upload
            </Button>
          </form>
        </Drawer>
      ) : null}
    </>
  );
}
