import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { enforceMarketplaceRateLimit } from "@/lib/api-rate-limit";
import { getMarketplaceAdminClient } from "@/lib/supabase/admin";
import { markMarketplaceApiKeyUsed, resolveMarketplaceApiUser } from "@/lib/api-auth";
import { hasJsonContentType, validateMarketplaceOrigin } from "@/lib/csrf-origin";

const validKinds = ["agent", "prompt", "tool", "skill", "bundle"];

export async function GET(request: NextRequest) {
  try {
    if (!await enforceMarketplaceRateLimit(request, "public-api", 120)) return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
    const client = await getMarketplaceServerClient();
    if (!client) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
    const params = request.nextUrl.searchParams;
    const q = (params.get("q") || "").replace(/[^a-zA-Z0-9 _-]/g, " ").trim().slice(0, 80);
    const kind = params.get("kind") || "";
    const category = params.get("category") || "";
    const sort = params.get("sort");
    const limit = Math.max(1, Math.min(Number(params.get("limit")) || 24, 60));
    const offset = Math.max(0, Math.min(Number(params.get("offset")) || 0, 10000));
    const fields = "id,slug,title,summary,kind,category,creator_name,creator_handle,rating_average,rating_count,download_count,updated_at,published_at,tags";
    let query = client.from("marketplace_listings_public").select(sort === "trending" ? `${fields},trend_score` : fields, { count: "exact" });
    if (q) {
      const terms = [...new Set(q.split(/\s+/).filter(Boolean))].slice(0, 5);
      query = query.or([`title.ilike.%${q}%`, `summary.ilike.%${q}%`, ...terms.map(term => `tags.cs.{${term}}`)].join(","));
    }
    if (validKinds.includes(kind)) query = query.eq("kind", kind);
    if (category) query = query.eq("category", category.slice(0, 80));
    if (sort === "popular") query = query.order("download_count", { ascending: false });
    else if (sort === "rated") query = query.order("rating_average", { ascending: false, nullsFirst: false });
    else if (sort === "trending") query = query.order("trend_score", { ascending: false });
    else query = query.order("published_at", { ascending: false });
    const { data, error, count } = await query.range(offset, offset + limit - 1);
    if (error) throw error;
    return NextResponse.json({ data: data ?? [], pagination: { limit, offset, total: count ?? 0, has_more: offset + limit < (count ?? 0) } }, { headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=45" } });
  } catch (error) {
    console.error("Marketplace listing API failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Registry could not be loaded." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!hasJsonContentType(request.headers.get("content-type"))) {
      return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415 });
    }
    const authorization = request.headers.get("authorization");
    const usesBearerToken = Boolean(authorization?.startsWith("Bearer "));
    if (!usesBearerToken) {
      const originCheck = validateMarketplaceOrigin(request.headers.get("origin"), process.env.MARKETPLACE_APP_ORIGIN);
      if (!originCheck.ok) return NextResponse.json({ error: originCheck.error }, { status: originCheck.status });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
    const payload = body as Record<string, unknown>;
    const title = typeof payload.title === "string" ? payload.title.trim() : "";
    const summary = typeof payload.summary === "string" ? payload.summary.trim() : "";
    const kind = typeof payload.kind === "string" ? payload.kind : "";
    if (title.length < 3 || title.length > 100 || summary.length < 10 || summary.length > 300 || !validKinds.includes(kind)) {
      return NextResponse.json({ error: "Title, summary or kind is invalid." }, { status: 400 });
    }
    if (!await enforceMarketplaceRateLimit(request, "listing-write", 30)) return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
    const user = await resolveMarketplaceApiUser(request, "write:own");
    if (!user) return NextResponse.json({ error: "Authenticated session or scoped API key required." }, { status: 401 });
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 65)}-${crypto.randomUUID().slice(0, 7)}`;
    const admin = getMarketplaceAdminClient();
    const { data, error } = await admin.from("marketplace_listings").insert({ owner_id: user.id, slug, title, summary, kind, status: "draft", description_md: "" }).select("id,slug,title,summary,kind,status,created_at").single();
    if (error) throw error;
    if (user.source === "api-key") await markMarketplaceApiKeyUsed(user.keyId);
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    console.error("Marketplace listing creation failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Listing draft could not be created." }, { status: 500 });
  }
}
