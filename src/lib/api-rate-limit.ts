import "server-only";
import {createHmac} from "node:crypto";
import type {NextRequest} from "next/server";
import {getMarketplaceAdminClient} from "@/lib/supabase/admin";

export async function enforceMarketplaceRateLimit(request:NextRequest,scope:string,limit=120){const secret=process.env.MARKETPLACE_SUPABASE_SECRET_KEY;if(!secret)throw new Error("Marketplace server configuration is incomplete.");const remote=request.headers.get("x-real-ip")||request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";const digest=createHmac("sha256",secret).update(remote).digest("hex");const admin=getMarketplaceAdminClient();const {data,error}=await admin.rpc("marketplace_consume_rate_limit",{p_bucket_key:`${scope}:${digest}`,p_max_hits:limit,p_window_seconds:60});if(error)throw error;return Boolean(data);}
