import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Sites" };

export default function Page() {
  return (
    <ComingSoon title="Sites" milestone="M3">
      Every demo and production site with deploys, uptime, SSL, domain expiry, PageSpeed and visits from Cloudflare and UptimeRobot.
    </ComingSoon>
  );
}
