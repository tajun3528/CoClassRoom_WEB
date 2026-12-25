"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useSession } from "@/components/auth";
import { ChatPanel } from "@/components/chat";
import { PageHeader } from "@/components/chrome";
import { getProfileName, listConversation, sendDirectMessage } from "@/lib/api/chat";
import { useInvalidate } from "@/lib/hooks";
import { CHAT_POLL_MS, qk } from "@/lib/queries";

export default function ConversationPage() {
  const { userId } = useParams<{ userId: string }>();
  const { profile } = useSession();
  const invalidate = useInvalidate();
  const name = useQuery({
    queryKey: qk.profileName(userId),
    queryFn: () => getProfileName(userId),
    staleTime: 10 * 60_000,
  });
  const messages = useQuery({
    queryKey: qk.conversation(userId),
    queryFn: () => listConversation(userId),
    refetchInterval: CHAT_POLL_MS,
  });

  async function send(body: string | null, file: File | null) {
    await sendDirectMessage(profile.id, userId, body, file);
    void invalidate(qk.conversation(userId), qk.conversations);
  }

  return (
    <div className="flex h-dvh flex-col">
      <PageHeader title={name.data ?? (name.isPending ? "" : "Conversation")} />
      <ChatPanel messages={messages.data} error={messages.error} myId={profile.id} onSend={send} />
    </div>
  );
}
