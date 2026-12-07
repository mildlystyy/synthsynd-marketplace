import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

export async function GET(request:NextRequest){
  const code=request.nextUrl.searchParams.get("code");const target=new URL(safeNext(request.nextUrl.searchParams.get("next"),request.url),request.url);
  if(code){const client=await getMarketplaceServerClient();if(client){const {error}=await client.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(target);}}
  return NextResponse.redirect(new URL("/sign-in?error=confirmation",request.url));
}
