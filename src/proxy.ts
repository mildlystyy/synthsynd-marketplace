import {createServerClient} from "@supabase/ssr";
import {NextResponse,type NextRequest} from "next/server";

export async function proxy(request:NextRequest){
  const url=process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return NextResponse.next({request});
  if(new URL(url).hostname!=="laxwqmyueoimfiboakok.supabase.co")throw new Error("Marketplace Supabase URL must target project laxwqmyueoimfiboakok.");
  let response=NextResponse.next({request});
  const client=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll(updates){updates.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});updates.forEach(({name,value,options})=>response.cookies.set(name,value,options));}}});
  await client.auth.getUser();
  return response;
}

export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"]};
