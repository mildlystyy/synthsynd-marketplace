"use client";
import Link from "next/link";import {useRouter} from "next/navigation";import {useState,type FormEvent} from "react";import {Bell,Bookmark,Box,Check,Settings2,ChartNoAxesColumnIncreasing,UsersRound} from "lucide-react";import {getMarketplaceBrowserClient} from "@/lib/supabase/browser";
export function DashboardNav({active}:{active:string}){const links=[["overview","/dashboard","Overview",Box],["agents","/dashboard/agents","Releases",Box],["analytics","/dashboard/analytics","Analytics",ChartNoAxesColumnIncreasing],["collections","/dashboard/collections","Collections",Bookmark],["bookmarks","/dashboard/bookmarks","Saved resources",Bookmark],["following","/dashboard/following","Following",UsersRound],["searches","/dashboard/searches","Saved searches",Bookmark],["notifications","/dashboard/notifications","Notifications",Bell],["settings","/dashboard/settings","Profile settings",Settings2]] as const;return <nav className="dashboard-nav">{links.map(([id,href,label,Icon])=><Link className={active===id?"active":""} href={href} key={id}><Icon size={15}/>{label}</Link>)}</nav>;}
export function RemoveBookmark({listingId}:{listingId:string}){const router=useRouter();const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");return <div className="workspace-action"><button className="remove-bookmark" disabled={busy} onClick={async()=>{setBusy(true);setMessage("");try{const client=getMarketplaceBrowserClient();if(!client)throw new Error("Marketplace connection is not configured.");const {data:{user}}=await client.auth.getUser();if(!user)throw new Error("Sign in again to update your saved resources.");const {error}=await client.from("marketplace_bookmarks").delete().eq("user_id",user.id).eq("listing_id",listingId);if(error)throw error;router.refresh();}catch(error){setMessage(error instanceof Error?error.message:"Could not remove this bookmark.");}finally{setBusy(false);}}}><Bookmark size={14}/> {busy?"Removing":"Remove"}</button>{message&&<span role="status">{message}</span>}</div>;}
export function MarkAllRead({ids}:{ids:string[]}){const router=useRouter();const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");return <div className="workspace-action"><button className="mark-read" disabled={busy||!ids.length} onClick={async()=>{setBusy(true);setMessage("");try{const client=getMarketplaceBrowserClient();if(!client)throw new Error("Marketplace connection is not configured.");const {data:{user}}=await client.auth.getUser();if(!user)throw new Error("Sign in again to update notifications.");const {error}=await client.from("marketplace_notifications").update({read_at:new Date().toISOString()}).in("id",ids).eq("user_id",user.id);if(error)throw error;router.refresh();}catch(error){setMessage(error instanceof Error?error.message:"Notifications could not be updated.");}finally{setBusy(false);}}}><Check size={14}/>{busy?"Updating":"Mark all as read"}</button>{message&&<span role="status">{message}</span>}</div>;}
function withTimeout<T>(request: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: number;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([request, timeout]).finally(() => window.clearTimeout(timer));
}

export function ProfileSettingsForm({initial}:{initial:{handle:string;display_name:string;bio:string;website_url:string|null;github_url:string|null}}){
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    setBusy(true);
    setMessage("");
    try{
      const form=new FormData(event.currentTarget);
      const cleanUrl=(key:string)=>{
        const value=String(form.get(key)||"").trim();
        if(!value)return null;
        const url=new URL(value);
        if(!["http:","https:"].includes(url.protocol))throw new Error("Links must use https:// or http://.");
        return url.toString();
      };
      const client=getMarketplaceBrowserClient();
      if(!client)throw new Error("Marketplace connection is not configured.");
      const {data:{user},error:authError}=await withTimeout(client.auth.getUser(),10000,"Checking your session timed out. Please try again.");
      if(authError)throw authError;
      if(!user)throw new Error("Your session has ended. Sign in again.");
      const website=cleanUrl("website_url");
      const github=cleanUrl("github_url");
      const controller=new AbortController();
      const timeoutId=window.setTimeout(()=>controller.abort(),15000);
      let result;
      try{
        result=await client.from("marketplace_profiles").update({
          handle:String(form.get("handle")||"").toLowerCase(),
          display_name:String(form.get("display_name")||"").trim(),
          bio:String(form.get("bio")||"").trim(),
          website_url:website,
          github_url:github,
          updated_at:new Date().toISOString(),
        }).eq("id",user.id).select("id").abortSignal(controller.signal).maybeSingle();
      }catch(error){
        if(controller.signal.aborted)throw new Error("Saving your profile timed out. Please try again.");
        throw error;
      }finally{
        window.clearTimeout(timeoutId);
      }
      if(controller.signal.aborted)throw new Error("Saving your profile timed out. Please try again.");
      if(result.error)throw result.error;
      if(!result.data)throw new Error("Your profile was not updated. Confirm your profile exists and try again.");
      setMessage("Profile saved successfully.");
    }catch(error){
      const code=error&&typeof error==="object"&&"code" in error?String(error.code):"";
      setMessage(code==="23505"?"That public handle is already in use.":error instanceof Error?error.message:"Profile could not be saved. Please try again.");
    }finally{
      setBusy(false);
    }
  }
return <form className="publish-form settings-form" onSubmit={submit}><label>Public handle<input name="handle" defaultValue={initial.handle} required minLength={3} maxLength={30} pattern="[a-z0-9_]+"/><small>Lowercase letters, numbers and underscores. Existing profile URLs will update with this handle.</small></label><label>Display name<input name="display_name" defaultValue={initial.display_name} required minLength={1} maxLength={80}/></label><label>Biography<textarea name="bio" rows={5} defaultValue={initial.bio} maxLength={1200}/></label><label>Website<input name="website_url" type="url" defaultValue={initial.website_url||""} placeholder="https://example.com"/></label><label>GitHub profile<input name="github_url" type="url" defaultValue={initial.github_url||""} placeholder="https://github.com/username"/></label><div className="publish-submit"><p>Your email and account credentials are never shown on your public profile.</p><button disabled={busy}>{busy?"Saving…":"Save profile"}</button></div>{message&&<p role="status" className="form-message">{message}</p>}</form>;}
