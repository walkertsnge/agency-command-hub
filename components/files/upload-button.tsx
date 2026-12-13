"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";

/** A labelled file picker that looks like a button. `onFiles` does the work and reports progress. */
export function UploadButton({
  label,
  accept,
  multiple,
  onFiles,
  className,
  testId,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[], progress: (done: number, total: number) => void) => Promise<void>;
  className?: string;
  testId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);

  return (
    <label
      className={cn(
        "relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-xs border border-line-hi px-4 text-[14px] text-ink transition-colors hover:border-ink-dim has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal",
        busy && "cursor-wait opacity-70",
        className,
      )}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={!!busy}
        data-testid={testId}
        className="sr-only"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          if (!files.length) return;
          setBusy({ done: 0, total: files.length });
          try {
            await onFiles(files, (done, total) => setBusy({ done, total }));
          } finally {
            setBusy(null);
            if (input.current) input.current.value = "";
          }
        }}
      />
      {busy ? <span className="tabular">{`Uploading ${busy.done}/${busy.total}`}</span> : label}
    </label>
  );
}
