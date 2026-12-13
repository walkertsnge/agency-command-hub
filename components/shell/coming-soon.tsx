import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

/** Placeholder for a section that a later milestone builds. Says so plainly. */
export function ComingSoon({ title, milestone, children }: { title: string; milestone: string; children: React.ReactNode }) {
  return (
    <>
      <PageHeader eyebrow={milestone} title={title} />
      <EmptyState title={`${title} arrives in ${milestone}`}>{children}</EmptyState>
    </>
  );
}
