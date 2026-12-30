"use client";

import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createProfile, fetchProfile } from "@/lib/api/auth";
import { UNIQUE_VIOLATION, errorCode, errorMessage } from "@/lib/api/core";
import { releasePush } from "@/lib/push";
import { supabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Button, CenteredSpinner } from "./ui";

/**
 * Where the signed-in user stands, mirroring the Flutter AuthController:
 * no session, a session without a profile yet (OAuth sign-in or a sign-up
 * whose role wasn't recorded), or ready to use the app.
 */
export type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "needsProfile"; user: User }
  | { status: "ready"; user: User; profile: Profile }
  | { status: "error"; message: string };

interface AuthContextValue {
  state: AuthState;
  /** Re-reads the session and profile, and returns the new state. */
  refresh: () => Promise<AuthState>;
  setProfile: (profile: Profile) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = use(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** The signed-in user and profile. Only for screens behind `RequireProfile`. */
export function useSession(): { user: User; profile: Profile; isTeacher: boolean } {
  const { state } = useAuth();
  if (state.status !== "ready") throw new Error("useSession needs a ready session");
  return { user: state.user, profile: state.profile, isTeacher: state.profile.role === "teacher" };
}

/**
 * Sign-up stores the chosen name and role in the user's metadata, so the
 * profile can be created as soon as the email is verified, even if that
 * happens after a reload or in another tab.
 */
async function resolveState(user: User | null): Promise<AuthState> {
  if (!user) return { status: "signedOut" };
  let profile = await fetchProfile(user.id);
  if (!profile) {
    const meta = user.user_metadata ?? {};
    const name = typeof meta.name === "string" ? meta.name.trim() : "";
    const role = meta.role;
    if (name && (role === "teacher" || role === "student")) {
      try {
        profile = await createProfile(user.id, name, role);
      } catch (e) {
        if (errorCode(e) !== UNIQUE_VIOLATION) throw e;
        profile = await fetchProfile(user.id);
      }
    }
  }
  return profile ? { status: "ready", user, profile } : { status: "needsProfile", user };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const queryClient = useQueryClient();
  const sequence = useRef(0);

  const refresh = useCallback(async (): Promise<AuthState> => {
    const run = ++sequence.current;
    let next: AuthState;
    try {
      const { data } = await supabase().auth.getUser();
      next = await resolveState(data.user);
    } catch (e) {
      next = { status: "error", message: errorMessage(e) };
    }
    // An older refresh finishing late must not overwrite a newer result.
    if (run === sequence.current) setState(next);
    return next;
  }, []);

  useEffect(() => {
    void refresh();
    const { data } = supabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        sequence.current++;
        setState({ status: "signedOut" });
        queryClient.clear();
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        // Deferred: calling Supabase from inside this callback can deadlock.
        setTimeout(() => void refresh(), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [refresh, queryClient]);

  const setProfile = useCallback(
    (profile: Profile) => {
      setState((current) => (current.status === "ready" ? { ...current, profile } : current));
      // The name and avatar also appear in member, team and chat lists.
      void queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const signOut = useCallback(async () => {
    await releasePush();
    try {
      await supabase().auth.signOut();
    } catch {
      // Signing out locally still matters if the server call fails.
    }
    sequence.current++;
    setState({ status: "signedOut" });
    queryClient.clear();
  }, [queryClient]);

  return <AuthContext value={{ state, refresh, setProfile, signOut }}>{children}</AuthContext>;
}

function AuthError({ message }: { message: string }) {
  const { refresh, signOut } = useAuth();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="max-w-md text-danger">{message}</p>
      <div className="flex gap-2">
        <Button onClick={() => void refresh()}>Retry</Button>
        <Button variant="outlined" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

/** The redirect a guard should make for this state, if any. */
function useRedirect(target: string | null) {
  const router = useRouter();
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
}

/** Wraps the app's screens: signed in with a profile, or off to the right place. */
export function RequireProfile({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  useRedirect(state.status === "signedOut" ? "/login" : state.status === "needsProfile" ? "/onboarding" : null);
  if (state.status === "error") return <AuthError message={state.message} />;
  if (state.status !== "ready") return <CenteredSpinner className="min-h-dvh items-center" />;
  return <>{children}</>;
}

/** Wraps role selection: signed in, but no profile yet. */
export function RequireNoProfile({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  useRedirect(state.status === "signedOut" ? "/login" : state.status === "ready" ? "/" : null);
  if (state.status === "error") return <AuthError message={state.message} />;
  if (state.status !== "needsProfile") return <CenteredSpinner className="min-h-dvh items-center" />;
  return <>{children}</>;
}

/** Wraps sign-in, sign-up and verification: sends signed-in users onward. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  useRedirect(state.status === "ready" ? "/" : state.status === "needsProfile" ? "/onboarding" : null);
  return <>{children}</>;
}
