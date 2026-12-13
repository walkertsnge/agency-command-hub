import { QuickAddButton } from "@/components/clients/quick-add";
import { PageHeader } from "@/components/ui/page-header";
import { TabNav } from "@/components/ui/tabs";

export default function PipelineLayout({ children }: LayoutProps<"/pipeline">) {
  return (
    <>
      <PageHeader eyebrow="Sales" title="Pipeline" actions={<QuickAddButton />} />
      <div className="mb-5">
        <TabNav
          label="Pipeline views"
          items={[
            { href: "/pipeline", label: "Board", exact: true },
            { href: "/pipeline/table", label: "Table" },
          ]}
        />
      </div>
      {children}
    </>
  );
}
