"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { compressToWebp } from "@/lib/images";
import { setBuildPicture, setTemplatePicture } from "@/lib/sites/library-actions";
import { createClient } from "@/lib/supabase/client";

/**
 * Uploads a preview picture (a screenshot of the design or site) to the private "library" bucket as
 * WebP, then records it on the build or template.
 */
export function PictureButton({ target, id, hasPicture, className }: { target: "builds" | "templates"; id: string; hasPicture: boolean; className?: string }) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    try {
      const out = await compressToWebp(file, 1600, 0.82);
      const path = `${target}/${id}/${crypto.randomUUID()}.webp`;
      const { error } = await createClient().storage.from("library").upload(path, out.blob, { contentType: "image/webp" });
      if (error) throw error;
      const res = target === "builds" ? await setBuildPicture(id, path) : await setTemplatePicture(id, path);
      if (!res.ok) throw new Error(res.error);
      toast({ tone: "ok", title: "Picture saved" });
      router.refresh();
    } catch (e) {
      toast({ tone: "danger", title: "Could not upload the picture", body: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <label
      className={cn(
        "inline-flex h-8 cursor-pointer items-center rounded-xs border border-line-hi px-4 text-[14px] text-ink-dim hover:border-ink-dim hover:text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-amber",
        busy && "cursor-wait opacity-70",
        className,
      )}
    >
      {busy ? "Uploading…" : hasPicture ? "Change picture" : "Add picture"}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </label>
  );
}

/** The preview picture, or a quiet placeholder with the name's initials. */
export function Preview({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase())
    .filter(Boolean)
    .join("");
  return (
    <div className={cn("relative aspect-[16/10] overflow-hidden rounded-xs border border-line bg-bg-deep/40", className)}>
      {src ? (
        // Signed, short-lived URLs from our own storage: next/image would cache them past expiry.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`Preview of ${name}`} loading="lazy" className="size-full object-cover object-top" />
      ) : (
        <div className="grid size-full place-items-center">
          <span aria-hidden className="text-[32px] tracking-wide text-ink-faint">
            {initials || "—"}
          </span>
          <span className="sr-only">No picture yet</span>
        </div>
      )}
    </div>
  );
}
