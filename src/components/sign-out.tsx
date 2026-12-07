"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {getMarketplaceBrowserClient} from "@/lib/supabase/browser";
export function SignOutButton(){const router=useRouter();const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);return <div className="signout-wrap"><button className="signout-button" disabled={busy} onClick={async()=>{setBusy(true);setMessage("");try{const client=getMarketplaceBrowserClient();if(!client)throw new Error("Marketplace connection is not configured.");const {error}=await client.auth.signOut();if(error)throw error;router.push("/");router.refresh();}catch(error){setMessage(error instanceof Error?error.message:"Could not sign out.");}finally{setBusy(false);}}}>{busy?"Signing out…":"Sign out"}</button>{message&&<span role="status">{message}</span>}</div>;}
