import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { HydrationMark } from "@/components/hydration-mark";
import { BOOT_DECIDER_SCRIPT } from "@/lib/boot-script";
import "./globals.css";

// next/font downloads these at build time and serves them from the app (self-hosted).
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "600"],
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
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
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
