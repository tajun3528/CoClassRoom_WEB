"use client";

import type { Provider } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth";
import { useToast } from "@/components/overlay";
import { Button, TextField } from "@/components/ui";
import { getOAuthProviders, oauthProviderLabels } from "@/lib/api/auth";
import { errorCode, errorMessage } from "@/lib/api/core";
import { qk } from "@/lib/queries";
import { supabase } from "@/lib/supabase/client";

export function LoginForm() {
  const { refresh } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const callbackError = useSearchParams().get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // If this fails (project unreachable, settings blocked), the OAuth buttons
  // simply don't show: email sign-in still works.
  const providers = useQuery({ queryKey: qk.oauthProviders, queryFn: getOAuthProviders, retry: false });

  async function signIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        if (errorCode(error) === "email_not_confirmed") {
          await supabase().auth.resend({ type: "signup", email: email.trim() });
          toast("Verify your email first. We sent you a new code.");
          router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`);
          return;
        }
        throw error;
      }
      const next = await refresh();
      if (next.status === "error") toast(next.message);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function signInWith(provider: string) {
    setBusy(true);
    const { error } = await supabase().auth.signInWithOAuth({
      provider: provider as Provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    // On success the browser is already leaving for the provider.
    if (error) {
      toast(errorMessage(error));
      setBusy(false);
    }
  }

  const enabledProviders = providers.data ?? [];

  return (
    <div>
      <p className="mb-6 text-center text-ink-muted">Sign in to continue</p>
      {callbackError && (
        <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {callbackError}
        </p>
      )}
      <form onSubmit={signIn} className="space-y-4">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" loading={busy} className="w-full">
          Sign in
        </Button>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link href="/signup" className="font-medium text-brand hover:underline">
          Don&apos;t have an account? Sign up
        </Link>
      </p>

      {enabledProviders.length > 0 && (
        <>
          <div className="my-6 flex items-center gap-3 text-sm text-ink-muted">
            <hr className="flex-1 border-line" />
            or
            <hr className="flex-1 border-line" />
          </div>
          <div className="space-y-3">
            {enabledProviders.map((provider) => (
              <Button
                key={provider}
                variant="outlined"
                className="w-full"
                disabled={busy}
                icon={<LogIn className="size-4" />}
                onClick={() => void signInWith(provider)}
              >
                {oauthProviderLabels[provider] ?? `Continue with ${provider}`}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
