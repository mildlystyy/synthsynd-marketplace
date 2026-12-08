import type { Metadata } from "next";

export const SITE_ORIGIN = "https://www.synthsyndworld.fun";

export type ShareImageKind =
  | "home" | "registry" | "resource" | "creator" | "collection" | "categories"
  | "developers" | "leaderboard" | "publishing" | "about" | "guidelines"
  | "privacy" | "api" | "report" | "auth" | "workspace" | "moderation"
  | "private-preview";

type PageMetadataInput = {
  title: string;
  description: string;
  path: string;
  imageKind: ShareImageKind;
  imageEyebrow?: string;
  noIndex?: boolean;
};

function normalize(value: string, maxLength: number) {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const title = normalize(input.title, 88) || "Synthsynd World";
  const description = normalize(input.description, 180) || "Discover and share practical AI systems built by the Synthsynd World community.";
  const canonical = new URL(input.path, SITE_ORIGIN);
  const imageUrl = new URL("/og", SITE_ORIGIN);
  imageUrl.searchParams.set("kind", input.imageKind);
  imageUrl.searchParams.set("title", title);
  imageUrl.searchParams.set("description", description);
  if (input.imageEyebrow) imageUrl.searchParams.set("eyebrow", normalize(input.imageEyebrow, 56));

  const socialTitle = title + " — Synthsynd World";
  const image = { url: imageUrl.toString(), width: 1200, height: 630, alt: socialTitle };

  return {
    title,
    description,
    alternates: { canonical: canonical.toString() },
    robots: input.noIndex ? {
      index: false,
      follow: false,
      googleBot: { index: false, follow: false, noimageindex: true },
    } : { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "en_US",
      url: canonical.toString(),
      siteName: "Synthsynd World",
      title: socialTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [image],
    },
  };
}

export const defaultPageMetadata = buildPageMetadata({
  title: "The open AI systems marketplace",
  description: "Discover community-built agents, prompts, tools, skills and bundles. Understand how each one works, then make it part of your own practice.",
  path: "/",
  imageKind: "home",
  imageEyebrow: "An open index for practical intelligence",
});