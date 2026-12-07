"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Download, Send, Star } from "lucide-react";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";
import { getBookmarkErrorMessage, toggleListingBookmark } from "@/lib/bookmarks";

export function ListingActions({ listingId, initialBookmarked=false, initialBookmarkError=false }: {listingId:string;initialBookmarked?:boolean;initialBookmarkError?:boolean}){
  const [saved,setSaved]=useState(initialBookmarked); const [notice,setNotice]=useState(initialBookmarkError?"Saved state could not be loaded. Clicking Save will check the current bookmark first.":""); const [busy,setBusy]=useState(false); const router=useRouter();
  useEffect(()=>{setSaved(initialBookmarked);setNotice(initialBookmarkError?"Saved state could not be loaded. Clicking Save will check the current bookmark first.":"");},[initialBookmarked,initialBookmarkError,listingId]);
  async function toggle(){if(busy)return;setBusy(true);setNotice("");try{const client=getMarketplaceBrowserClient();if(!client)throw new Error("Marketplace connection is not configured.");const {data:{user},error:authError}=await client.auth.getUser();if(authError)throw authError;if(!user){router.push("/sign-in");return;}const nextSaved=await toggleListingBookmark(client,user.id,listingId);setSaved(nextSaved);setNotice(nextSaved?"Saved to your resources.":"Removed from your saved resources.");router.refresh();}catch(error){setNotice(getBookmarkErrorMessage(error));}finally{setBusy(false);}}
  return <div className="listing-actions"><a href={`/api/listings/${listingId}/download`} className="button-light"><Download size={16}/> Download free</a><button className={`bookmark-button ${saved?"saved":""}`} onClick={toggle} disabled={busy}><Bookmark size={16} fill={saved?"currentColor":"none"}/>{saved?"Saved":"Save"}</button>{notice&&<span role="status">{notice}</span>}</div>;
}

export function ReviewForm({listingId}:{listingId:string}){
  const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);const router=useRouter();
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const formElement=event.currentTarget;const form=new FormData(formElement);setBusy(true);setNotice("");try{const client=getMarketplaceBrowserClient();if(!client)throw new Error("Marketplace connection is not configured.");const {data:{user}}=await client.auth.getUser();if(!user){router.push("/sign-in");return;}const {error}=await client.from("marketplace_reviews").upsert({user_id:user.id,listing_id:listingId,rating:Number(form.get("rating")),body:String(form.get("body")||"")},{onConflict:"user_id,listing_id"});if(error)throw error;setNotice("Your review has been saved.");router.refresh();}catch(error){setNotice(error instanceof Error?error.message:"Your review could not be saved.");}finally{setBusy(false);}}
  return <form onSubmit={submit} className="review-form"><label>Rating<select name="rating" defaultValue="5"><option value="5">5 — Excellent</option><option value="4">4 — Very good</option><option value="3">3 — Useful</option><option value="2">2 — Needs work</option><option value="1">1 — Poor</option></select></label><label>Your review<textarea name="body" rows={3} maxLength={3000} placeholder="What should another creator know?"/></label><button disabled={busy}><Star size={15}/> {busy?"Saving…":"Submit review"}</button>{notice&&<p role="status" className="form-message">{notice}</p>}</form>;
}

export function CommentForm({listingId}:{listingId:string}){
  const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);const router=useRouter();
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const formElement=event.currentTarget;setBusy(true);setNotice("");try{const client=getMarketplaceBrowserClient();if(!client)throw new Error("Marketplace connection is not configured.");const {data:{user}}=await client.auth.getUser();if(!user){router.push("/sign-in");return;}const form=new FormData(formElement);const {error}=await client.from("marketplace_comments").insert({user_id:user.id,listing_id:listingId,body:String(form.get("body")||"")});if(error)throw error;setNotice("Your comment has been posted.");formElement.reset();router.refresh();}catch(error){setNotice(error instanceof Error?error.message:"Your comment could not be posted.");}finally{setBusy(false);}}
  return <form onSubmit={submit} className="comment-form"><textarea name="body" rows={3} minLength={1} maxLength={3000} required placeholder="Ask a question or share a useful observation…"/><div><span>Keep the discussion constructive and specific.</span><button disabled={busy}><Send size={14}/>{busy?"Posting…":"Post comment"}</button></div>{notice&&<p role="status" className="form-message">{notice}</p>}</form>;
}
