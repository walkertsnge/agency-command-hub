"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { UploadButton } from "@/components/files/upload-button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { PHOTO_TAGS } from "@/lib/clients/constants";
import { registerAsset, updateAsset } from "@/lib/clients/files";
import { compressToWebp, extractPalette, safeFileName } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

export type AssetView = {
  id: string;
  kind: "logo" | "photo" | "font" | "other";
  path: string;
  tags: string[];
  is_real_and_approved: boolean;
  meta: { original_name?: string; colors?: string[]; source?: string } | null;
  url: string | null;
};

function useUploader(clientId: string) {
  const router = useRouter();
  const toast = useToast();
  return async (kind: AssetView["kind"], files: File[], progress: (d: number, t: number) => void) => {
    const supabase = createClient();
    let done = 0;
    for (const file of files) {
      try {
        const isImage = file.type.startsWith("image/") && file.type !== "image/svg+xml";
        const colors = kind === "logo" && file.type.startsWith("image/") ? await extractPalette(file).catch(() => []) : undefined;
        const out = isImage && kind === "photo" ? await compressToWebp(file) : null;
        const body = out?.blob ?? file;
        const name = out ? `${crypto.randomUUID()}.webp` : `${crypto.randomUUID()}-${safeFileName(file.name)}`;
        const path = `${clientId}/${kind === "photo" ? "photos" : kind === "logo" ? "brand" : "fonts"}/${name}`;
        const { error } = await supabase.storage.from("client-files").upload(path, body, { contentType: out ? "image/webp" : file.type || undefined });
        if (error) throw error;
        const res = await registerAsset({ clientId, path, kind, originalName: file.name.slice(0, 200), width: out?.width, height: out?.height, colors });
        if (!res.ok) throw new Error(res.error);
      } catch (e) {
        toast({ tone: "danger", title: `Could not upload ${file.name}`, body: e instanceof Error ? e.message : undefined });
      }
      progress(++done, files.length);
    }
    router.refresh();
  };
}

export function BrandAssets({ clientId, assets, brandColoursNote }: { clientId: string; assets: AssetView[]; brandColoursNote: string | null }) {
  const upload = useUploader(clientId);
  const logos = assets.filter((a) => a.kind === "logo");
  const photos = assets.filter((a) => a.kind === "photo");
  const fonts = assets.filter((a) => a.kind === "font" || a.kind === "other");
  const [tag, setTag] = useState<string | null>(null);
  const shown = tag ? photos.filter((p) => p.tags.includes(tag)) : photos;

  return (
    <div className="flex flex-col gap-6">
      <p role="note" className="rounded-xs border border-line-hi bg-transparent px-4 py-2 text-[14px] text-ink">
        <span className="font-medium text-warn">Hard rule: </span>
        never present AI-generated imagery as the client&apos;s real premises, staff or work. Only photos marked “real and approved” go on their site as theirs.
      </p>

      <section aria-labelledby="logos-h" className="panel p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 id="logos-h" className="text-[20px]">
            Logo and colours
          </h2>
          <UploadButton label="Upload logo" accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf" onFiles={(f, p) => upload("logo", f, p)} testId="upload-logo" />
        </div>
        {brandColoursNote ? <p className="mb-4 text-[14px] text-ink-dim">From the intake: “{brandColoursNote}”</p> : null}
        {logos.length === 0 ? (
          <p className="text-[14px] text-ink-dim">No logo yet.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {logos.map((l) => (
              <li key={l.id} className="rounded-xs border border-line p-4" data-testid="logo-asset">
                <div className="grid h-32 place-items-center bg-[repeating-conic-gradient(var(--glass-2)_0_25%,var(--glass-solid)_0_50%)] bg-[length:16px_16px]">
                  {l.url && !l.path.endsWith(".pdf") ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed URL, not optimisable
                    <img data-true-colour src={l.url} alt={`Logo: ${l.meta?.original_name ?? "file"}`} className="max-h-28 max-w-full object-contain" />
                  ) : (
                    <span className="text-[14px] text-ink-dim">{l.meta?.original_name ?? "PDF logo"}</span>
                  )}
                </div>
                <Swatches asset={l} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="photos-h" className="panel p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 id="photos-h" className="text-[20px]">
            Photos <span className="tabular text-[14px] text-ink-dim">{photos.length}</span>
          </h2>
          <UploadButton label="Upload photos" accept="image/jpeg,image/png,image/webp,image/heic" multiple onFiles={(f, p) => upload("photo", f, p)} testId="upload-photos" />
        </div>
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter photos by tag">
          {[null, ...PHOTO_TAGS].map((t) => (
            <button
              key={t ?? "all"}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(t)}
              className={cn("h-8 rounded-xs border px-4 text-[14px] capitalize", tag === t ? "border-amber text-ink" : "border-line-hi text-ink-dim hover:text-ink")}
            >
              {t ?? "All"}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="text-[14px] text-ink-dim">{photos.length ? "No photos with this tag." : "No photos yet. Ask for 10 to 15 real ones in the intake."}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {shown.map((p) => (
              <PhotoCard key={p.id} photo={p} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="fonts-h" className="panel p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 id="fonts-h" className="text-[20px]">
            Fonts and other files
          </h2>
          <UploadButton label="Upload font" accept=".woff2,.woff,.ttf,.otf" onFiles={(f, p) => upload("font", f, p)} />
        </div>
        {fonts.length === 0 ? (
          <p className="text-[14px] text-ink-dim">None.</p>
        ) : (
          <ul className="text-[14px]">
            {fonts.map((f) => (
              <li key={f.id} className="tabular border-b border-line py-2 last:border-0">
                {f.meta?.original_name ?? f.path.split("/").pop()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Swatches({ asset }: { asset: AssetView }) {
  const router = useRouter();
  const toast = useToast();
  const [colors, setColors] = useState(asset.meta?.colors ?? []);
  const [, start] = useTransition();

  function save(next: string[]) {
    setColors(next);
    start(async () => {
      const res = await updateAsset({ id: asset.id, colors: next });
      if (!res.ok) toast({ tone: "danger", title: res.error });
      router.refresh();
    });
  }

  return (
    <div className="mt-4">
      <p className="label mb-2">Palette</p>
      <ul className="flex flex-wrap gap-2" data-testid="palette">
        {colors.map((c, i) => (
          <li key={`${c}-${i}`} className="flex items-center gap-2">
            <label className="relative block size-7 cursor-pointer rounded-xs border border-line-hi" style={{ background: c }}>
              <span className="sr-only">{`Colour ${i + 1}, ${c}. Change it`}</span>
              <input type="color" value={c} onChange={(e) => save(colors.map((x, j) => (j === i ? e.target.value : x)))} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
            <span className="tabular text-[12px] text-ink-dim">{c}</span>
          </li>
        ))}
        {colors.length < 8 ? (
          <li>
            <button type="button" onClick={() => save([...colors, "#888888"])} className="h-7 rounded-xs border border-dashed border-line-hi px-2 text-[12px] text-ink-dim hover:text-ink">
              Add colour
            </button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function PhotoCard({ photo }: { photo: AssetView }) {
  const router = useRouter();
  const toast = useToast();
  const [tags, setTags] = useState(photo.tags);
  const [approved, setApproved] = useState(photo.is_real_and_approved);
  const [, start] = useTransition();

  function save(patch: { tags?: string[]; isRealAndApproved?: boolean }) {
    start(async () => {
      const res = await updateAsset({ id: photo.id, ...patch } as Parameters<typeof updateAsset>[0]);
      if (!res.ok) toast({ tone: "danger", title: res.error });
      router.refresh();
    });
  }

  return (
    <li className="overflow-hidden rounded-xs border border-line" data-testid="photo-asset">
      <div className="aspect-[4/3] bg-glass-2">
        {photo.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL, not optimisable
          <img data-true-colour src={photo.url} alt={photo.meta?.original_name ?? "Client photo"} loading="lazy" className="size-full object-cover" />
        ) : null}
      </div>
      <div className="flex flex-col gap-2 p-2">
        <div className="flex flex-wrap gap-2">
          {PHOTO_TAGS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tags.includes(t)}
              onClick={() => {
                const next = tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t];
                setTags(next);
                save({ tags: next });
              }}
              className={cn("h-6 rounded-xs border px-2 text-[12px] capitalize", tags.includes(t) ? "border-amber text-ink" : "border-line text-ink-dim hover:text-ink")}
            >
              {t}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink">
          <input
            type="checkbox"
            checked={approved}
            onChange={(e) => {
              setApproved(e.target.checked);
              save({ isRealAndApproved: e.target.checked });
            }}
            className="size-3.5 accent-[var(--ok)]"
          />
          Real and approved for use
        </label>
        {photo.meta?.source === "intake" ? <span className="text-[12px] text-ink-dim">From the intake form</span> : null}
      </div>
    </li>
  );
}
