"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth";
import { useToast } from "@/components/overlay";
import { Button, TextField } from "@/components/ui";
import { errorMessage } from "@/lib/api/core";
import { supabase } from "@/lib/supabase/client";

export function VerifyEmailForm() {
  const email = useSearchParams().get("email") ?? "";
  const { refresh } = useAuth();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase().auth.verifyOtp({ email, token: code.trim(), type: "signup" });
      if (error) throw error;
      // Creates the profile from the name and role chosen at sign-up.
      const next = await refresh();
      if (next.status === "error") toast(next.message);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setResending(true);
    try {
      const { error } = await supabase().auth.resend({ type: "signup", email });
      if (error) throw error;
      toast("Code resent");
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setResending(false);
    }
  }

  if (!email) {
    return (
      <p className="text-center text-ink-muted">
        This link is missing the email address.{" "}
        <Link href="/signup" className="font-medium text-brand hover:underline">
          Start again
        </Link>
      </p>
    );
  }

  return (
    <div>
      <h1 className="mb-2 text-center text-xl text-ink">Verify your email</h1>
      <p className="mb-6 text-center text-ink-muted">We sent a 6-digit code to {email}</p>
      <form onSubmit={verify} className="space-y-4">
        <TextField
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Button type="submit" loading={busy} className="w-full">
          Verify
        </Button>
        <Button variant="text" className="w-full" loading={resending} disabled={busy} onClick={() => void resend()}>
          Resend code
        </Button>
      </form>
    </div>
  );
}
