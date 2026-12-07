import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getMarketplaceServerClient } from "@/lib/supabase/server";
import { getMarketplaceAdminClient } from "@/lib/supabase/admin";
import { validateMarketplaceOrigin } from "@/lib/csrf-origin";

const validUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;if(!validUuid.test(id))return NextResponse.json({error:"Invalid resource."},{status:400});
  try{
    // Public downloads remain available to ordinary navigation requests, which
    // commonly omit Origin. Only associate a download with a session when the
    // browser supplies the configured same-origin header.
    let attributedUserId:string|null=null;
    const origin=request.headers.get("origin");
    if(origin){const originCheck=validateMarketplaceOrigin(origin,process.env.MARKETPLACE_APP_ORIGIN);if(!originCheck.ok)return NextResponse.json({error:originCheck.error},{status:originCheck.status});const session=await getMarketplaceServerClient();const {data:{user}}=session?await session.auth.getUser():{data:{user:null}};attributedUserId=user?.id??null;}
    const admin=getMarketplaceAdminClient();
    const address=request.headers.get("x-real-ip")||request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
    const key=createHmac("sha256",process.env.MARKETPLACE_SUPABASE_SECRET_KEY!).update(address).digest("hex");
    const {data:allowed,error:limitError}=await admin.rpc("marketplace_consume_rate_limit",{p_bucket_key:`download:${key}`,p_max_hits:30,p_window_seconds:60});
    if(limitError)throw limitError;if(!allowed)return NextResponse.json({error:"Download rate limit reached. Try again shortly."},{status:429});
    const {data:listing,error:listingError}=await admin.from("marketplace_listings").select("id,current_version,status").eq("id",id).eq("status","published").maybeSingle();
    if(listingError)throw listingError;if(!listing?.current_version)return NextResponse.json({error:"This release is not available."},{status:404});
    const {data:version,error:versionError}=await admin.from("marketplace_listing_versions").select("id,package_path,package_filename").eq("listing_id",id).eq("version",listing.current_version).maybeSingle();
    if(versionError)throw versionError;if(!version)return NextResponse.json({error:"The current package is unavailable."},{status:404});
    const {data:signed,error:signedError}=await admin.storage.from("agent-packages").createSignedUrl(version.package_path,90,{download:version.package_filename.replace(/[\r\n"\\]/g,"_")});
    if(signedError||!signed)throw signedError||new Error("Signed download could not be created.");
    const {error:downloadLogError}=await admin.from("marketplace_downloads").insert({user_id:attributedUserId,listing_id:id,version_id:version.id});
    if(downloadLogError)console.error("Marketplace download log failed",downloadLogError.message);
    const {error:eventLogError}=await admin.from("marketplace_listing_events").insert({listing_id:id,actor_id:attributedUserId,event:"download"});
    if(eventLogError)console.error("Marketplace download analytics write failed",eventLogError.message);
    return NextResponse.redirect(signed.signedUrl,302);
  }catch(error){
    console.error("Marketplace download failed",error instanceof Error?error.message:"unknown error");
    return NextResponse.json({error:"Download could not be prepared."},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
