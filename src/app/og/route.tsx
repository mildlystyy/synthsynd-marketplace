import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ShareImageKind } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const knownKinds = new Set<ShareImageKind>([
  "home", "registry", "resource", "creator", "collection", "categories",
  "developers", "leaderboard", "publishing", "about", "guidelines",
  "privacy", "api", "report", "auth", "workspace", "moderation", "private-preview",
]);

const defaultEyebrows: Record<ShareImageKind, string> = {
  home: "AN OPEN INDEX FOR PRACTICAL INTELLIGENCE",
  registry: "THE OPEN REGISTRY",
  resource: "COMMUNITY RELEASE",
  creator: "PEOPLE BEHIND THE RELEASES",
  collection: "A COMMUNITY-CURATED PATH",
  categories: "FIND YOUR FIELD OF WORK",
  developers: "DEVELOPER RESOURCES",
  leaderboard: "COMMUNITY RANKINGS",
  publishing: "CREATOR STUDIO / NEW RELEASE",
  about: "ABOUT / SYNTHSYND WORLD",
  guidelines: "COMMUNITY / GUIDELINES",
  privacy: "PRIVACY / PLATFORM INFORMATION",
  api: "DEVELOPER API",
  report: "COMMUNITY SAFETY",
  auth: "MEMBER ACCESS",
  workspace: "YOUR PLACE IN THE WORLD",
  moderation: "STAFF / MODERATION",
  "private-preview": "STAFF / PRIVATE PREVIEW",
};

let logoPromise: Promise<string | null> | undefined;

async function getLogoDataUrl() {
  logoPromise ??= readFile(join(process.cwd(), "public", "logo.png"))
    .then((file) => "data:image/png;base64," + file.toString("base64"))
    .catch(() => null);
  return logoPromise;
}

function safeText(value: string | null, maxLength: number) {
  return (value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requestedKind = params.get("kind") as ShareImageKind | null;
  const kind = requestedKind && knownKinds.has(requestedKind) ? requestedKind : "home";
  const title = safeText(params.get("title"), 88) || "Useful systems start somewhere.";
  const description = safeText(params.get("description"), 180) || "Discover and share practical AI systems built by the Synthsynd World community.";
  const eyebrow = safeText(params.get("eyebrow"), 56) || defaultEyebrows[kind];
  const logo = await getLogoDataUrl();
  const titleSize = title.length > 48 ? 52 : title.length > 30 ? 60 : 70;

  return new ImageResponse(
    (
      <div style={{ width: "1200px", height: "630px", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", backgroundColor: "#f2f0ea", backgroundImage: "linear-gradient(135deg, #f5f3ed 0%, #e8efea 100%)", color: "#17211f", fontFamily: "Arial, sans-serif" }}>
        <div style={{ position: "absolute", right: "-80px", top: "100px", width: "410px", height: "410px", border: "1px solid #d4ded8", borderRadius: "50%", opacity: 0.72 }} />
        <div style={{ position: "absolute", right: "35px", top: "205px", width: "310px", height: "1px", backgroundColor: "#9bcfc4", transform: "rotate(-28deg)" }} />
        <header style={{ height: "86px", display: "flex", alignItems: "center", padding: "0 54px", backgroundColor: "#121a19", color: "#f4f2ec", borderBottom: "1px solid #30413d" }}>
          {logo ? <img src={logo} style={{ width: 54, height: 54, objectFit: "cover" }} /> : <div style={{ width: 42, height: 42, border: "2px solid #31988f" }} />}
          <div style={{ display: "flex", marginLeft: "14px", alignItems: "center" }}>
            <span style={{ fontSize: "19px", fontWeight: 700, letterSpacing: "1.5px" }}>SYNTHSYND</span>
            <span style={{ fontSize: "19px", marginLeft: "8px", color: "#aab5b0", letterSpacing: "1px" }}>WORLD</span>
          </div>
          <div style={{ display: "flex", marginLeft: "auto", color: "#b7c9c3", fontSize: "14px", letterSpacing: "2px" }}>OPEN CATALOG / COMMUNITY BUILT</div>
        </header>
        <main style={{ display: "flex", flex: 1, alignItems: "center", padding: "38px 64px 34px", gap: "32px" }}>
          <div style={{ display: "flex", flexDirection: "column", width: "790px", position: "relative" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div style={{ width: "34px", height: "2px", backgroundColor: "#31988f" }} />
              <span style={{ fontSize: "15px", color: "#50645d", letterSpacing: "2.3px", fontWeight: 600 }}>{eyebrow.toUpperCase()}</span>
            </div>
            <div style={{ display: "flex", marginTop: "28px", fontSize: titleSize.toString() + "px", lineHeight: 1.03, fontWeight: 600, letterSpacing: "-2.8px", maxWidth: "790px", overflow: "hidden" }}>{title}</div>
            <div style={{ display: "flex", marginTop: "21px", color: "#56635e", fontSize: "24px", lineHeight: 1.36, maxWidth: "735px" }}>{description}</div>
          </div>
          <div style={{ width: "220px", height: "220px", marginLeft: "auto", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "#08090e", border: "1px solid #8ccbc0", position: "relative" }}>
            {logo ? <img src={logo} style={{ width: 198, height: 198, objectFit: "cover" }} /> : <span style={{ color: "#31988f", fontSize: "74px" }}>SW</span>}
          </div>
        </main>
        <footer style={{ height: "58px", display: "flex", alignItems: "center", padding: "0 64px", backgroundColor: "#121a19", color: "#d8e0db", fontSize: "14px", letterSpacing: "2px" }}>
          <span>DISCOVER · PUBLISH · IMPROVE</span>
          <span style={{ marginLeft: "auto", color: "#a6c1b9" }}>SYNTHSYNDWORLD.FUN</span>
        </footer>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}
