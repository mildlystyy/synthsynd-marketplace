
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";
import "./marketplace-atelier.css";

export const metadata: Metadata = {
  title: {
    default: "Synthsynd World — The open AI systems marketplace",
    template: "%s — Synthsynd World",
  },
  description:
    "Discover and share agents, prompts, tools, skills and collections built by the community.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
