import "server-only";
import {createHash} from "node:crypto";
import type {NextRequest} from "next/server";
import {getMarketplaceAdminClient} from "@/lib/supabase/admin";
import {getMarketplaceServerClient} from "@/lib/supabase/server";

export async function resolveMarketplaceApiUser(request:NextRequest,scope:string){
  const authorization=request.headers.get("authorization");
  if(!authorization?.startsWith("Bearer ")){
    const session=await getMarketplaceServerClient();if(!session)return null;
    const {data:{user}}=await session.auth.getUser();return user?{id:user.id,source:"session" as const}:null;
  }
  const raw=authorization.slice(7).trim();if(!/^synth_[A-Za-z0-9_-]{40,80}$/.test(raw))return null;
  const hash=createHash("sha256").update(raw).digest("hex");const admin=getMarketplaceAdminClient();
  const {data:key,error}=await admin.from("marketplace_api_keys").select("id,user_id,scopes").eq("key_hash",hash).is("revoked_at",null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle();
  if(error||!key||!key.scopes.includes(scope))return null;
  return {id:key.user_id,source:"api-key" as const,keyId:key.id};
}

export async function markMarketplaceApiKeyUsed(keyId:string){
  const admin=getMarketplaceAdminClient();
  await admin.from("marketplace_api_keys").update({last_used_at:new Date().toISOString()}).eq("id",keyId);
}
