import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Saira } from "next/font/google";
import { HydrationMark } from "@/components/hydration-mark";
import { BOOT_DECIDER_SCRIPT } from "@/lib/boot-script";
import "./globals.css";

// next/font downloads these at build time and serves them from the app (self-hosted).
// Saira (variable, with a width axis) for titles, navigation and buttons: thin, wide and technical.
const saira = Saira({
  variable: "--font-saira",
  subsets: ["latin"],
  axes: ["wdth"],
});

// IBM Plex Sans for body text: light, clear and readable at 15px on a phone.
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["300", "400", "500"],
});

// IBM Plex Mono for every number, ID, date and timestamp.
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["300", "400", "500"],
});

export const metadata: Metadata = {
  title: { default: "Command Hub", template: "%s · Command Hub" },
  description: "Agency Command Hub",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${saira.variable} ${plex.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        {/* Decides before first paint whether the boot sequence plays (see lib/boot-script.ts). */}
        <script dangerouslySetInnerHTML={{ __html: BOOT_DECIDER_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <HydrationMark />
      </body>
    </html>
  );
}
