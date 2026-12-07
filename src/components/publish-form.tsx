"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";
import { kinds } from "@/lib/types";
import { isValidSemver, SEMVER_PATTERN } from "@/lib/semver";

const maxBytes = 100 * 1024 * 1024;
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70);

export function PublishForm(){
  const [notice,setNotice]=useState(""); const [busy,setBusy]=useState(false); const router=useRouter();
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault(); const formElement=event.currentTarget; setNotice(""); setBusy(true);
    let cleanupClient:ReturnType<typeof getMarketplaceBrowserClient>=null; let unattachedStagedPath:string|null=null;
    try{
      const supabase=getMarketplaceBrowserClient(); cleanupClient=supabase; if(!supabase){setNotice("Marketplace backend is not configured yet. This form will work after the dedicated project setup is completed.");return;}
      const {data:{user},error:authError}=await supabase.auth.getUser(); if(authError||!user){router.push("/sign-in?next=/publish");return;}
      const form=new FormData(formElement); const file=form.get("package");
      if(!(file instanceof File)||file.size===0)throw new Error("Choose a package to publish.");
      if(file.size>maxBytes)throw new Error("Packages must be smaller than 100 MB.");
      const cover=form.get("media");
      if(cover instanceof File&&cover.size>0&&(!["image/png","image/jpeg","image/webp","image/avif"].includes(cover.type)||cover.size>8*1024*1024))throw new Error("Cover images must be PNG, JPEG, WebP or AVIF and smaller than 8 MB.");
      const title=String(form.get("title")||"").trim(); const summary=String(form.get("summary")||"").trim();
      const version=String(form.get("version")||"1.0.0").trim(); const kind=String(form.get("kind")||"agent");
      if(!isValidSemver(version))throw new Error("Enter a valid semantic version, such as 1.0.0 or 1.2.0-beta.1.");
      const categorySlug=String(form.get("category")||""); const description=String(form.get("description")||"").trim();
      const categoryResult=categorySlug?await supabase.from("marketplace_categories").select("id").eq("slug",categorySlug).maybeSingle():{data:null,error:null};
      if(categoryResult.error)throw categoryResult.error;
      const baseSlug=slugify(title); const slug=`${baseSlug}-${crypto.randomUUID().slice(0,7)}`;
      const {data:listing,error:createError}=await supabase.from("marketplace_listings").insert({owner_id:user.id,slug,title,summary,description_md:description,kind,status:"draft",category_id:categoryResult.data?.id??null,current_version:version}).select("id").single();
      if(createError||!listing)throw createError||new Error("Could not create a draft release.");
      const safeName=file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-120)||"package.zip";
      const path=`${user.id}/${listing.id}/${crypto.randomUUID()}-${safeName}`;
      const {error:uploadError}=await supabase.storage.from("agent-packages").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});
      if(uploadError)throw uploadError;
      if(cover instanceof File&&cover.size>0){const mediaPath=`${user.id}/${listing.id}/${crypto.randomUUID()}-${cover.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100)}`;const {error:mediaError}=await supabase.storage.from("agent-media-staging").upload(mediaPath,cover,{contentType:cover.type,upsert:false});if(mediaError)throw mediaError;unattachedStagedPath=mediaPath;const {error:recordError}=await supabase.from("marketplace_listing_media").insert({listing_id:listing.id,bucket_id:"agent-media-staging",object_path:mediaPath,alt_text:`Cover image for ${title}`,sort_order:0});if(recordError)throw recordError;unattachedStagedPath=null;}
      const {error:versionError}=await supabase.from("marketplace_listing_versions").insert({listing_id:listing.id,version,changelog:String(form.get("changelog")||""),package_path:path,package_filename:safeName,package_mime:file.type||"application/octet-stream",package_bytes:file.size,created_by:user.id});
      if(versionError)throw versionError;
      const {error:submitError}=await supabase.from("marketplace_listings").update({status:"pending"}).eq("id",listing.id);
      if(submitError)throw submitError;
      setNotice("Your release has been submitted for moderation. It is not public until a moderator approves it.");
      formElement.reset();
    }catch(error){let stagedCleanupFailed=false;if(unattachedStagedPath&&cleanupClient){try{const {error:cleanupError}=await cleanupClient.storage.from("agent-media-staging").remove([unattachedStagedPath]);stagedCleanupFailed=Boolean(cleanupError);}catch{stagedCleanupFailed=true;}}const message=error instanceof Error?error.message:"The release could not be submitted. Your draft may still be available in your dashboard.";setNotice(stagedCleanupFailed?`${message} A private staged cover file may need cleanup.`:message);}
    finally{setBusy(false);}
  }
  return <form className="publish-form" onSubmit={submit}>
    <div className="form-section-head"><span>01 / DESCRIPTION</span><p>Give people enough context to understand what your release does.</p></div>
    <div className="form-two"><label>Resource name<input name="title" required minLength={3} maxLength={100} placeholder="e.g. Research synthesis workflow"/></label><label>Format<select name="kind" defaultValue="agent">{kinds.map((kind)=><option key={kind.id} value={kind.id}>{kind.label.slice(0,-1)}</option>)}</select></label></div>
    <label>Short description<textarea name="summary" rows={2} required minLength={10} maxLength={300} placeholder="What can someone accomplish with it?"/></label>
    <label>How it works<textarea name="description" rows={5} maxLength={30000} placeholder="Explain capabilities, setup, requirements and limitations. Markdown is supported."/></label>
    <div className="form-two"><label>Category<select name="category" defaultValue=""><option value="">Select a category</option><option value="research-analysis">Research & analysis</option><option value="writing-communication">Writing & communication</option><option value="software-development">Software development</option><option value="business-operations">Business operations</option><option value="data-automation">Data & automation</option><option value="creative-practice">Creative practice</option><option value="education-learning">Education & learning</option><option value="personal-workflows">Personal workflows</option></select></label><label>Version<input name="version" defaultValue="1.0.0" required pattern={SEMVER_PATTERN} title="Use semantic versioning, for example 1.0.0 or 1.2.0-beta.1"/></label></div>
    <label>Package file<input className="file-input" type="file" name="package" required accept=".zip,.json,.md,.txt,.tar.gz,.gz,application/zip,application/json,text/markdown,text/plain,application/gzip"/><small>Up to 100 MB. Stored privately and served as a download only. The application never runs uploaded code.</small></label>
    <label>Cover image <span className="optional-label">OPTIONAL</span><input className="file-input" type="file" name="media" accept="image/png,image/jpeg,image/webp,image/avif"/><small>PNG, JPEG, WebP or AVIF. Up to 8 MB. No SVG or executable formats.</small></label>
    <label>Release notes<textarea name="changelog" rows={3} maxLength={3000} placeholder="What’s included in this release?"/></label>
    <div className="publish-submit"><p>Publishing, discovery and downloads are free. New releases enter moderation before becoming public. <Link href="/guidelines">Community guidelines</Link></p><button disabled={busy}>{busy?"Submitting…":"Submit for review"}</button></div>
    {notice&&<p className="form-message" role="status">{notice}</p>}
  </form>;
}
