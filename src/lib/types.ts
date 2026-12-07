export type ListingKind = "agent" | "prompt" | "tool" | "skill" | "bundle";

export type Listing = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  kind: ListingKind;
  category: string | null;
  creator_name: string;
  creator_handle: string;
  creator_avatar_url: string | null;
  icon_url: string | null;
  rating_average: number | null;
  rating_count: number;
  download_count: number;
  updated_at: string;
  tags: string[];
};

export type Category = { slug: string; name: string; listing_count: number };

export const kinds: { id: ListingKind; label: string }[] = [
  { id: "agent", label: "Agents" },
  { id: "prompt", label: "Prompts" },
  { id: "tool", label: "Tools" },
  { id: "skill", label: "Skills" },
  { id: "bundle", label: "Bundles" },
];
