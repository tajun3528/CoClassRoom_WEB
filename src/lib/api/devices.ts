import { supabase } from "@/lib/supabase/client";
import { rpc, unwrap } from "./core";

/**
 * Saves this browser's push token for the signed-in user. A browser keeps one
 * token for everyone who signs in on it, so this takes the token over from
 * whichever account registered it before.
 */
export async function registerDeviceToken(token: string): Promise<void> {
  await rpc("register_device_token", { p_token: token, p_platform: "web" });
}

/** Stops pushes to this browser. Only removes the token if it's the caller's. */
export async function removeDeviceToken(token: string): Promise<void> {
  unwrap(await supabase().from("device_tokens").delete().eq("token", token));
}
