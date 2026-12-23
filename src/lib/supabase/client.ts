import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const isSupabaseConfigured = supabaseUrl !== "" && supabasePublishableKey !== "";

let browserClient: SupabaseClient | undefined;

/**
 * The browser Supabase client. It keeps the session in cookies, so `proxy.ts`
 * and the OAuth callback route see the same session the browser wrote.
 *
 * Only call this in the browser: event handlers, effects and query functions.
 */
export function supabase(): SupabaseClient {
  browserClient ??= createBrowserClient(supabaseUrl, supabasePublishableKey);
  return browserClient;
}
