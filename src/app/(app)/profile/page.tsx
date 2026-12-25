"use client";

import { Camera, KeyRound, User } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useAuth, useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { Modal, ModalActions, useToast } from "@/components/overlay";
import { Avatar, Button, Chip, IconButton, Page, Spinner, TextField } from "@/components/ui";
import { updateAvatar, updatePersonalInfo } from "@/lib/api/auth";
import { useAction } from "@/lib/hooks";
import { supabase } from "@/lib/supabase/client";

export default function ProfilePage() {
  const { user, profile, isTeacher } = useSession();
  const { setProfile } = useAuth();
  const save = useAction();
  const avatar = useAction();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [resetting, setResetting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const updated = await save.run(
      () => updatePersonalInfo(profile.id, { name: name.trim(), phone: phone.trim() || null, bio: bio.trim() || null }),
      "Profile updated",
    );
    if (updated) setProfile(updated);
  }

  async function uploadAvatar(file: File) {
    const updated = await avatar.run(() => updateAvatar(profile.id, file));
    if (updated) setProfile(updated);
  }

  return (
    <>
      <PageHeader title="Profile" />
      <Page className="max-w-lg">
        <div className="flex flex-col items-center gap-2">
          <div className="relative">
            <Avatar src={profile.avatar_url} size={96}>
              <User className="size-12" />
            </Avatar>
            <IconButton
              label="Change profile picture"
              tone="filled"
              className="absolute -right-1 -bottom-1 size-9"
              disabled={avatar.pending}
              onClick={() => fileInput.current?.click()}
            >
              {avatar.pending ? <Spinner className="size-4" /> : <Camera className="size-4" />}
            </IconButton>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void uploadAvatar(file);
              }}
            />
          </div>
          <Chip>{isTeacher ? "Teacher" : "Student"}</Chip>
        </div>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <h2 className="text-lg font-medium">Personal info</h2>
          <TextField label="Full name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField label="Email" type="email" value={user.email ?? ""} disabled readOnly />
          <TextField
            label="Phone (optional)"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <TextField
            label="About me (optional)"
            multiline
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value as string)}
          />
          <Button type="submit" className="w-full" loading={save.pending}>
            Save changes
          </Button>
        </form>

        <section className="mt-10 space-y-3">
          <h2 className="text-lg font-medium">Security</h2>
          <Button variant="outlined" icon={<KeyRound className="size-4" />} onClick={() => setResetting(true)}>
            Reset password
          </Button>
        </section>
      </Page>
      {resetting && user.email && <ResetPasswordModal email={user.email} onClose={() => setResetting(false)} />}
    </>
  );
}

/** Emails a 6-digit recovery code, then checks it and sets the new password. */
function ResetPasswordModal({ email, onClose }: { email: string; onClose: () => void }) {
  const toast = useToast();
  const sending = useAction();
  const resetting = useAction();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  async function sendCode() {
    const sent = await sending.run(async () => {
      const { error } = await supabase().auth.resetPasswordForEmail(email);
      if (error) throw error;
      return true;
    }, codeSent ? "Code resent" : undefined);
    if (sent) setCodeSent(true);
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    const done = await resetting.run(async () => {
      // Checking the code signs this user in again; the new password is set on that session.
      const verified = await supabase().auth.verifyOtp({ email, token: code.trim(), type: "recovery" });
      if (verified.error) throw verified.error;
      const updated = await supabase().auth.updateUser({ password });
      if (updated.error) throw updated.error;
      return true;
    });
    if (!done) return;
    toast("Password reset");
    onClose();
  }

  return (
    <Modal title="Reset password" onClose={onClose}>
      <form onSubmit={reset} className="space-y-4">
        <p>
          Send a reset code to <span className="font-medium">{email}</span>
        </p>
        {!codeSent ? (
          <Button variant="outlined" loading={sending.pending} onClick={() => void sendCode()}>
            Send code
          </Button>
        ) : (
          <>
            <TextField
              label="6-digit code"
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <TextField
              label="New password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button variant="text" loading={sending.pending} onClick={() => void sendCode()}>
              Resend code
            </Button>
          </>
        )}
        <ModalActions>
          <Button variant="text" onClick={onClose}>
            Cancel
          </Button>
          {codeSent && (
            <Button type="submit" loading={resetting.pending}>
              Reset password
            </Button>
          )}
        </ModalActions>
      </form>
    </Modal>
  );
}
