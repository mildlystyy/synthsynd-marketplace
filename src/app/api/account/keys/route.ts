import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { enforceMarketplaceRateLimit } from "@/lib/api-rate-limit";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { getMarketplaceAdminClient } from "@/lib/supabase/admin";
import { validateCookieMutationRequest } from "@/lib/csrf-origin";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  const client = await getMarketplaceServerClient();
  if (!client) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { data, error } = await client.from("marketplace_api_keys").select("id,name,key_prefix,scopes,last_used_at,expires_at,created_at")
    .eq("user_id", user.id).is("revoked_at", null).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load API keys." }, { status: 503 });
  return NextResponse.json({ data: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  try {
    const client = await getMarketplaceServerClient();
    if (!client) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
    const { data: { user } } = await client.auth.getUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const guard = validateCookieMutationRequest(request.headers.get("origin"), request.headers.get("content-type"), process.env.MARKETPLACE_APP_ORIGIN);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    if (name.length < 1) return NextResponse.json({ error: "Give this key a name." }, { status: 400 });
    if (!await enforceMarketplaceRateLimit(request, "api-key-create", 5)) {
      return NextResponse.json({ error: "Key creation limit reached." }, { status: 429 });
    }

    const raw = `synth_${randomBytes(32).toString("base64url")}`;
    const hash = createHash("sha256").update(raw).digest("hex");
    const expiresAt = body.expiresInDays === 90 ? new Date(Date.now() + 90 * 86400000).toISOString() : null;
    const admin = getMarketplaceAdminClient();
    const { error } = await admin.from("marketplace_api_keys").insert({
      user_id: user.id, name, key_hash: hash, key_prefix: raw.slice(0, 15),
      scopes: ["read:own", "write:own"], expires_at: expiresAt,
    });
    if (error) throw error;
    return NextResponse.json({ data: { name, key: raw, prefix: raw.slice(0, 15), scopes: ["read:own", "write:own"], expires_at: expiresAt } }, {
      status: 201, headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Marketplace API key creation failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "API key could not be created." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const client = await getMarketplaceServerClient();
    if (!client) return NextResponse.json({ error: "Marketplace is not configured." }, { status: 503 });
    const { data: { user } } = await client.auth.getUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const guard = validateCookieMutationRequest(request.headers.get("origin"), request.headers.get("content-type"), process.env.MARKETPLACE_APP_ORIGIN, false);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

    const id = request.nextUrl.searchParams.get("id") || "";
    if (!uuid.test(id)) return NextResponse.json({ error: "Invalid key id." }, { status: 400 });
    const admin = getMarketplaceAdminClient();
    const { error } = await admin.from("marketplace_api_keys").update({ revoked_at: new Date().toISOString() })
      .eq("id", id).eq("user_id", user.id).is("revoked_at", null);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Marketplace API key revocation failed", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "API key could not be revoked." }, { status: 500 });
  }
}
