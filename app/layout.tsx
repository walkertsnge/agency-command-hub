import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { HydrationMark } from "@/components/hydration-mark";
import { BOOT_DECIDER_SCRIPT } from "@/lib/boot-script";
import "./globals.css";

// next/font downloads these at build time and serves them from the app (self-hosted).
// Geist for headings and UI; Geist Mono for every number, ID, date and timestamp.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Inter stays for body text: it reads better at 15px for long notes.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500"],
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
      className={`${geist.variable} ${geistMono.variable} ${inter.variable} h-full antialiased`}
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
