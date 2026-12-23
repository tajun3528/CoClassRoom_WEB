import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Where OAuth providers send the browser back to. Trades the one-time code
 * for a session cookie, then lets the app decide: home, or role selection
 * for a first-time sign-in.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (!code) {
    const description = searchParams.get("error_description") ?? "Sign-in was cancelled or failed.";
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(description)}`, origin));
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error.message)}`, origin));
  }
  return NextResponse.redirect(new URL("/", origin));
}
