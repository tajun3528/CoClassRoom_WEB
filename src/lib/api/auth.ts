import { supabase, supabasePublishableKey, supabaseUrl } from "@/lib/supabase/client";
import type { Profile, UserRole } from "@/lib/types";
import { publicUrl, single, unwrap, uploadFile } from "./core";

/** OAuth providers Supabase Auth supports, with the button label for each. */
export const oauthProviderLabels: Record<string, string> = {
  google: "Continue with Google",
  github: "Continue with GitHub",
  apple: "Continue with Apple",
  azure: "Continue with Microsoft",
  bitbucket: "Continue with Bitbucket",
  discord: "Continue with Discord",
  facebook: "Continue with Facebook",
  figma: "Continue with Figma",
  gitlab: "Continue with GitLab",
  kakao: "Continue with Kakao",
  keycloak: "Continue with Keycloak",
  linkedin_oidc: "Continue with LinkedIn",
  notion: "Continue with Notion",
  slack_oidc: "Continue with Slack",
  spotify: "Continue with Spotify",
  twitch: "Continue with Twitch",
  twitter: "Continue with X",
  workos: "Continue with WorkOS",
  zoom: "Continue with Zoom",
};

/**
 * The OAuth providers enabled on this project, read from the public Auth
 * settings endpoint, so the sign-in screen only offers what will work.
 */
export async function getOAuthProviders(): Promise<string[]> {
  const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: supabasePublishableKey },
  });
  if (!response.ok) throw new Error(`Could not load sign-in options (${response.status}).`);
  const settings = (await response.json()) as { external?: Record<string, boolean> };
  return Object.entries(settings.external ?? {})
    .filter(([name, enabled]) => enabled && name in oauthProviderLabels)
    .map(([name]) => name);
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const rows = unwrap(await supabase().from("profiles").select("*").eq("id", userId).limit(1)) as Profile[];
  return rows[0] ?? null;
}

export async function createProfile(id: string, name: string, role: UserRole): Promise<Profile> {
  return single(
    await supabase().from("profiles").insert([{ id, name, role }]).select(),
    "Could not create your profile.",
  );
}

export async function updatePersonalInfo(
  id: string,
  values: { name: string; phone: string | null; bio: string | null },
): Promise<Profile> {
  return single(
    await supabase().from("profiles").update(values).eq("id", id).select(),
    "Profile not found.",
  );
}

/**
 * Replaces the avatar in place (`<uid>/avatar.<ext>`) and stores its public URL
 * with a version suffix: the storage CDN caches public files, so the old
 * picture would otherwise keep showing for up to an hour.
 */
export async function updateAvatar(id: string, file: File): Promise<Profile> {
  const extension = file.name.includes(".") ? file.name.split(".").pop() : "jpg";
  const key = await uploadFile("avatars", `${id}/avatar.${extension}`, file, { overwrite: true });
  const url = `${publicUrl("avatars", key)}?v=${Date.now()}`;
  return single(
    await supabase().from("profiles").update({ avatar_url: url }).eq("id", id).select(),
    "Profile not found.",
  );
}
