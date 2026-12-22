"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { saveIntakeAnswers } from "@/lib/clients/files";
import { SECTIONS, type IntakeData } from "@/lib/intake/schema";
import { IntakeFields } from "./intake-fields";

/** The Intake tab: every answer, editable by staff (from the interview, or corrections). */
export function StaffIntake({ clientId, slug, initial, uploads }: { clientId: string; slug: string; initial: IntakeData; uploads: { photos: number; logos: number } }) {
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<IntakeData>(initial);
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();

  function save() {
    start(async () => {
      const res = await saveIntakeAnswers(clientId, data);
      if (!res.ok) return toast({ tone: "danger", title: res.error });
      setDirty(false);
      toast({ tone: "ok", title: "Intake answers saved", body: `${res.data.pct}% complete.` });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {SECTIONS.map((section) => (
        <section key={section.id} aria-labelledby={`intake-${section.id}`} className="panel p-6">
          <h2 id={`intake-${section.id}`} className="mb-4 text-[20px]">
            {section.title.en}
          </h2>
          {section.uploads ? (
            <p className="mb-4 text-[14px] text-ink-dim">
              {section.uploads === "photo" ? `${uploads.photos} photo${uploads.photos === 1 ? "" : "s"}` : `${uploads.logos} logo file${uploads.logos === 1 ? "" : "s"}`} uploaded.{" "}
              <Link href={`/clients/${slug}/brand`} className="rounded-xs text-amber hover:underline">
                Open Brand & assets
              </Link>
            </p>
          ) : null}
          {section.fields.length ? (
            <IntakeFields
              section={section}
              data={data}
              lang="en"
              onChange={(k, v) => {
                setData((d) => ({ ...d, [k]: v }));
                setDirty(true);
              }}
            />
          ) : null}
        </section>
      ))}
      <div className="sticky bottom-4 flex justify-end">
        <Button variant="primary" onClick={save} loading={pending} disabled={!dirty}>
          {dirty ? "Save answers" : "Saved"}
        </Button>
      </div>
    </div>
  );
}
