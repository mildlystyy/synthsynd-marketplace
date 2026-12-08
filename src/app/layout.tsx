
import type { Metadata } from "next";
import { defaultPageMetadata, SITE_ORIGIN } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";
import "./marketplace-atelier.css";

export const metadata: Metadata = {
  ...defaultPageMetadata,
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: "The open AI systems marketplace",
    template: "%s — Synthsynd World",
  },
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
