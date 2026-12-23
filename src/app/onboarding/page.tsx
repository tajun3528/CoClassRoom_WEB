"use client";

import { GraduationCap } from "lucide-react";
import { useState, type FormEvent } from "react";
import { RequireNoProfile, useAuth } from "@/components/auth";
import { useToast } from "@/components/overlay";
import { RolePicker } from "@/components/role-picker";
import { Button, TextField } from "@/components/ui";
import { createProfile } from "@/lib/api/auth";
import { errorMessage } from "@/lib/api/core";
import type { UserRole } from "@/lib/types";

/** Role selection for an account without a profile yet, e.g. a first OAuth sign-in. */
export default function OnboardingPage() {
  return (
    <RequireNoProfile>
      <RoleSelection />
    </RequireNoProfile>
  );
}

function RoleSelection() {
  const { state, refresh, signOut } = useAuth();
  const toast = useToast();
  const user = state.status === "needsProfile" ? state.user : null;
  const suggestedName = (user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "") as string;
  const [role, setRole] = useState<UserRole>("student");
  const [name, setName] = useState(suggestedName);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      await createProfile(user.id, name.trim(), role);
      await refresh();
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <GraduationCap className="size-14 text-brand" aria-hidden />
          <h1 className="text-2xl text-ink">One more step</h1>
          <p className="text-ink-muted">Welcome, {user?.email}</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <RolePicker value={role} onChange={setRole} />
          <TextField
            label="Full name"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" loading={busy} className="w-full">
            Continue
          </Button>
          <Button variant="text" className="w-full" onClick={() => void signOut()}>
            Use a different account
          </Button>
        </form>
      </div>
    </main>
  );
}
