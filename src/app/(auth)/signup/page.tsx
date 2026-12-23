"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/auth";
import { useToast } from "@/components/overlay";
import { RolePicker } from "@/components/role-picker";
import { Button, TextField } from "@/components/ui";
import { errorMessage } from "@/lib/api/core";
import { supabase } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/types";

export default function SignupPage() {
  const { refresh } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [role, setRole] = useState<UserRole>("student");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const trimmedEmail = email.trim();
      const { data, error } = await supabase().auth.signUp({
        email: trimmedEmail,
        password,
        // Kept on the account so the profile can be created once the email is verified.
        options: { data: { name: name.trim(), role } },
      });
      if (error) throw error;
      // With email confirmation on, Supabase answers a sign-up for an existing
      // address with an obfuscated user that has no identities.
      if (data.user && data.user.identities?.length === 0) {
        throw new Error("An account with this email already exists. Sign in instead.");
      }
      if (!data.session) {
        router.push(`/verify-email?email=${encodeURIComponent(trimmedEmail)}`);
        return;
      }
      const next = await refresh();
      if (next.status === "error") toast(next.message);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-center text-xl text-ink">Create account</h1>
      <form onSubmit={submit} className="space-y-4">
        <RolePicker value={role} onChange={setRole} />
        <TextField
          label="Full name"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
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
          autoComplete="new-password"
          required
          minLength={6}
          hint="At least 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" loading={busy} className="w-full">
          Create account
        </Button>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="font-medium text-brand hover:underline">
          Already have an account? Sign in
        </Link>
      </p>
    </div>
  );
}
