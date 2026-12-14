"use client";

import { Input, Select, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import type { IntakeData, IntakeField, IntakeSection, Lang } from "@/lib/intake/schema";

/** Renders one section's questions. Controlled: `data` in, `onChange(key, value)` out. */
export function IntakeFields({ section, data, lang, onChange, disabled }: { section: IntakeSection; data: IntakeData; lang: Lang; onChange: (key: string, value: string | boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      {section.fields.map((f) => (
        <FieldFor key={f.key} field={f} value={data[f.key]} lang={lang} onChange={(v) => onChange(f.key, v)} disabled={disabled} />
      ))}
    </div>
  );
}

function FieldFor({ field: f, value, lang, onChange, disabled }: { field: IntakeField; value: string | boolean | undefined; lang: Lang; onChange: (v: string | boolean) => void; disabled?: boolean }) {
  const label = f.label[lang];
  const hint = "hint" in f && f.hint ? f.hint[lang] : undefined;
  switch (f.kind) {
    case "textarea":
      return <Textarea label={label} hint={hint} name={f.key} maxLength={f.max} rows={3} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} disabled={disabled} />;
    case "choice":
      return (
        <Select
          label={label}
          hint={hint}
          name={f.key}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={lang === "es" ? "Elige una opción" : "Choose one"}
          options={f.options.map((o) => ({ value: o.value, label: o.label[lang] }))}
          disabled={disabled}
        />
      );
    case "check":
      return (
        <label className={cn("flex cursor-pointer items-start gap-3 text-[15px] text-ink", disabled && "cursor-not-allowed opacity-60")}>
          <input type="checkbox" name={f.key} checked={value === true} onChange={(e) => onChange(e.target.checked)} disabled={disabled} className="mt-1 size-4 shrink-0 accent-[var(--signal)]" />
          <span>{label}</span>
        </label>
      );
    default:
      return (
        <Input
          label={label}
          hint={hint}
          name={f.key}
          type={f.kind}
          inputMode={f.kind === "tel" ? "tel" : f.kind === "email" ? "email" : f.kind === "url" ? "url" : undefined}
          placeholder={f.kind === "url" ? "https://" : undefined}
          autoComplete={f.autoComplete ?? "off"}
          maxLength={f.max}
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      );
  }
}
