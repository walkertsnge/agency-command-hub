"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { compressToWebp, extractPalette } from "@/lib/images";
import { registerIntakeUpload, removeIntakeUpload, saveIntake, type IntakeState } from "@/lib/intake/actions";
import { completeness, intakeDataSchema, MAX_PHOTOS, MIN_PHOTOS, SECTIONS, type IntakeData, type Lang } from "@/lib/intake/schema";
import { createClient } from "@/lib/supabase/client";
import { IntakeFields } from "./intake-fields";

type Upload = { id: string; kind: "logo" | "photo"; name: string | null; preview?: string };

const COPY = {
  en: {
    intro: (b: string) => `Tell us about ${b}. It takes about 15 minutes and saves as you go, so you can stop and come back with the same link.`,
    saving: "Saving…",
    saved: "Saved",
    failed: "Not saved. Check your connection.",
    complete: "complete",
    photos: (n: number) => `${n} of ${MIN_PHOTOS}–${MAX_PHOTOS} photos`,
    addPhotos: "Add photos",
    addLogo: "Add logo",
    remove: "Remove",
    uploading: (d: number, t: number) => `Uploading ${d} of ${t}…`,
    tooMany: `You can upload up to ${MAX_PHOTOS} photos.`,
    uploadFailed: (n: string) => `Could not upload ${n}.`,
    submit: "Send my answers",
    submitNote: "You can send it now and add anything missing later by message.",
    thanks: "Thank you. We have your answers.",
    thanksBody: "We will be in touch on WhatsApp about the next step.",
    noPasswords: "Never send passwords in this form.",
  },
  es: {
    intro: (b: string) => `Cuéntanos sobre ${b}. Son unos 15 minutos y se guarda solo: puedes parar y volver con el mismo enlace.`,
    saving: "Guardando…",
    saved: "Guardado",
    failed: "No se ha guardado. Revisa tu conexión.",
    complete: "completado",
    photos: (n: number) => `${n} de ${MIN_PHOTOS}–${MAX_PHOTOS} fotos`,
    addPhotos: "Añadir fotos",
    addLogo: "Añadir logo",
    remove: "Quitar",
    uploading: (d: number, t: number) => `Subiendo ${d} de ${t}…`,
    tooMany: `Puedes subir hasta ${MAX_PHOTOS} fotos.`,
    uploadFailed: (n: string) => `No se ha podido subir ${n}.`,
    submit: "Enviar mis respuestas",
    submitNote: "Puedes enviarlo ya y mandarnos lo que falte por mensaje.",
    thanks: "Gracias. Ya tenemos tus respuestas.",
    thanksBody: "Te escribiremos por WhatsApp con el siguiente paso.",
    noPasswords: "No envíes nunca contraseñas en este formulario.",
  },
} as const;

const LOGO_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "application/pdf": "pdf" };

export function PublicIntake({ token, initial, initialLang }: { token: string; initial: IntakeState; initialLang: Lang }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [data, setData] = useState<IntakeData>(() => intakeDataSchema.parse(initial.data ?? {}));
  const [uploads, setUploads] = useState<Upload[]>(initial.uploads);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [submitted, setSubmitted] = useState(initial.submitted);
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(data);
  const t = COPY[lang];

  const counts = { photos: uploads.filter((u) => u.kind === "photo").length, logos: uploads.filter((u) => u.kind === "logo").length };
  const pct = completeness(data, counts);

  function persist() {
    setStatus("saving");
    saveIntake(token, latest.current).then((res) => {
      if (res.ok) setStatus("saved");
      else if (res.error === "closed") setClosed(true);
      else setStatus("failed");
    });
  }

  function change(key: string, value: string | boolean) {
    const next = { ...latest.current, [key]: value };
    latest.current = next;
    setData(next);
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persist, 1200);
  }

  async function upload(kind: "logo" | "photo", files: File[]) {
    setMessage(null);
    if (kind === "photo" && counts.photos + files.length > MAX_PHOTOS) {
      setMessage(t.tooMany);
      files = files.slice(0, Math.max(0, MAX_PHOTOS - counts.photos));
    }
    const supabase = createClient();
    setBusy({ done: 0, total: files.length });
    let done = 0;
    for (const file of files) {
      try {
        let body: Blob = file;
        let ext = LOGO_EXT[file.type] ?? "";
        let size: { width?: number; height?: number } = {};
        let colors: string[] | undefined;
        if (kind === "photo") {
          const out = await compressToWebp(file);
          body = out.blob;
          ext = "webp";
          size = { width: out.width, height: out.height };
        } else if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
          colors = await extractPalette(file).catch(() => undefined);
        }
        if (!ext) throw new Error("type");
        const path = `intake/${token}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("client-files").upload(path, body, { contentType: kind === "photo" ? "image/webp" : file.type });
        if (error) throw error;
        const res = await registerIntakeUpload(token, { kind, path, originalName: file.name.slice(0, 200), ...size, colors });
        if (!res.ok) {
          if (res.error === "closed") setClosed(true);
          throw new Error(res.error);
        }
        setUploads((u) => [...u, { id: res.data.id, kind, name: file.name, preview: URL.createObjectURL(body) }]);
      } catch {
        setMessage(t.uploadFailed(file.name));
      }
      setBusy({ done: ++done, total: files.length });
    }
    setBusy(null);
    persist(); // completeness depends on uploads
  }

  function remove(id: string) {
    start(async () => {
      const res = await removeIntakeUpload(token, id);
      if (res.ok) {
        setUploads((u) => u.filter((x) => x.id !== id));
        persist();
      }
    });
  }

  function submit() {
    if (timer.current) clearTimeout(timer.current);
    start(async () => {
      const res = await saveIntake(token, latest.current, true);
      if (res.ok) setSubmitted(true);
      else if (res.error === "closed") setClosed(true);
      else setStatus("failed");
    });
  }

  const header = (
    <div className="mb-6 flex items-center justify-between gap-3">
      <p className="tabular text-[11px] tracking-[0.2em] text-ink-dim">WEBSITE INTAKE</p>
      <div role="group" aria-label="Language / Idioma" className="flex">
        {(["en", "es"] as const).map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={lang === l}
            onClick={() => setLang(l)}
            className={cn("tabular h-9 min-w-11 border px-3 text-[13px] uppercase first:rounded-l-xs last:rounded-r-xs", lang === l ? "border-signal text-ink" : "border-line-hi text-ink-dim")}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );

  if (submitted || closed) {
    return (
      <div>
        {header}
        <div className="panel p-6" role="status">
          <h1 className="text-[24px] text-ink">{submitted ? t.thanks : lang === "es" ? "Este enlace ya no está activo." : "This link is no longer open."}</h1>
          <p className="mt-2 text-ink-dim">{submitted ? t.thanksBody : lang === "es" ? "Pídenos un enlace nuevo por WhatsApp." : "Ask us for a new link on WhatsApp."}</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {header}
      <h1 className="text-[28px] leading-tight text-ink">{initial.business_name}</h1>
      <p className="mt-2 text-ink-dim">{t.intro(initial.business_name)}</p>

      <div className="sticky top-0 z-10 -mx-4 mt-5 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span>
            <span className="tabular text-ink" data-testid="public-pct">
              {pct}%
            </span>{" "}
            <span className="text-ink-dim">{t.complete}</span>
          </span>
          <span role="status" aria-live="polite" className={cn("text-ink-dim", status === "failed" && "text-danger")}>
            {status === "saving" ? t.saving : status === "saved" ? t.saved : status === "failed" ? t.failed : ""}
          </span>
        </div>
        <div className="mt-2 h-1 bg-line" aria-hidden>
          <div className="h-full bg-signal transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <form onSubmit={(e) => e.preventDefault()} className="mt-6 flex flex-col gap-6" noValidate>
        {SECTIONS.map((section) => (
          <section key={section.id} aria-labelledby={`s-${section.id}`} className="panel p-4 sm:p-5">
            <h2 id={`s-${section.id}`} className="text-lg text-ink">
              {section.title[lang]}
            </h2>
            {section.intro ? <p className="mt-1 text-[14px] text-ink-dim">{section.intro[lang]}</p> : null}
            {section.id === "domain" ? <p className="mt-1 text-[14px] text-warn">{t.noPasswords}</p> : null}

            {section.uploads ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex h-12 cursor-pointer items-center rounded-xs border border-signal/60 bg-signal/10 px-4 text-[15px] text-signal has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-signal">
                    <input
                      type="file"
                      className="sr-only"
                      data-testid={section.uploads === "photo" ? "intake-photos" : "intake-logo"}
                      accept={section.uploads === "photo" ? "image/*" : "image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"}
                      multiple={section.uploads === "photo"}
                      disabled={!!busy}
                      onChange={(e) => {
                        const files = [...(e.target.files ?? [])];
                        e.target.value = "";
                        if (files.length) void upload(section.uploads!, files);
                      }}
                    />
                    {section.uploads === "photo" ? t.addPhotos : t.addLogo}
                  </label>
                  {section.uploads === "photo" ? <span className="tabular text-[13px] text-ink-dim">{t.photos(counts.photos)}</span> : null}
                  {busy ? (
                    <span role="status" className="tabular text-[13px] text-ink-dim">
                      {t.uploading(busy.done, busy.total)}
                    </span>
                  ) : null}
                </div>
                {message && section.uploads ? (
                  <p role="alert" className="mt-2 text-[14px] text-danger">
                    {message}
                  </p>
                ) : null}
                <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {uploads
                    .filter((u) => u.kind === section.uploads)
                    .map((u) => (
                      <li key={u.id} className="relative border border-line" data-testid="intake-upload">
                        {u.preview ? (
                          // eslint-disable-next-line @next/next/no-img-element -- local object URL
                          <img src={u.preview} alt={u.name ?? ""} className="aspect-square w-full object-cover" />
                        ) : (
                          <div className="grid aspect-square place-items-center p-1 text-center text-[11px] break-all text-ink-dim">{u.name}</div>
                        )}
                        <button type="button" onClick={() => remove(u.id)} className="absolute top-1 right-1 h-7 rounded-xs bg-bg/90 px-2 text-[11px] text-ink" aria-label={`${t.remove} ${u.name ?? ""}`}>
                          {t.remove}
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}

            {section.fields.length ? (
              <div className="mt-4">
                <IntakeFields section={section} data={data} lang={lang} onChange={change} />
              </div>
            ) : null}
          </section>
        ))}

        <div className="flex flex-col gap-2 pb-10">
          <Button variant="primary" size="lg" onClick={submit} loading={pending} disabled={!!busy}>
            {t.submit}
          </Button>
          <p className="text-center text-[13px] text-ink-dim">{t.submitNote}</p>
        </div>
      </form>
    </div>
  );
}
