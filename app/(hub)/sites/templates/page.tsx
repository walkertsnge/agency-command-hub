import type { Metadata } from "next";
import { TemplateLibrary } from "@/components/sites/templates";
import { listTemplates } from "@/lib/sites/library-queries";

export const metadata: Metadata = { title: "Templates · Sites" };

export default async function TemplatesPage() {
  return <TemplateLibrary templates={await listTemplates()} />;
}
