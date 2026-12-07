import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

function config() {
  const url = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (new URL(url).hostname !== "laxwqmyueoimfiboakok.supabase.co") {
    throw new Error("Marketplace Supabase URL must target project laxwqmyueoimfiboakok.");
  }
  return { url, key };
}

export async function getMarketplaceServerClient() {
  const values = config();
  if (!values) return null;
  const cookieStore = await cookies();
  return createServerClient(values.url, values.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (updates) => {
        try {
          updates.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot write cookies; Route Handlers and Server Actions can.
        }
      },
    },
  });
}
