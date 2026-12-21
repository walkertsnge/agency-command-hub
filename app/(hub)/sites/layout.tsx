import { PageHeader } from "@/components/ui/page-header";
import { TabNav } from "@/components/ui/tabs";

export default function SitesLayout({ children }: LayoutProps<"/sites">) {
  return (
    <>
      <PageHeader eyebrow="Builds" title="Sites" description="Every build from first design to live site, the templates they start from, and the health of what is online." />
      <div className="mb-6">
        <TabNav
          label="Sites"
          items={[
            { href: "/sites", label: "Library", exact: true },
            { href: "/sites/templates", label: "Templates" },
            { href: "/sites/monitoring", label: "Monitoring" },
          ]}
        />
      </div>
      {children}
    </>
  );
}
