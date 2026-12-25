"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { Modal, useToast } from "@/components/overlay";
import { Avatar, Fab, FabArea, ListItem, Page, QueryView } from "@/components/ui";
import { listConversationSummaries, listMessageableUsers } from "@/lib/api/chat";
import { listMyClassrooms } from "@/lib/api/classroom";
import { useAction } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import type { Profile } from "@/lib/types";
import { classColorFor, fmtShortDate } from "@/lib/utils";

export default function MessagesPage() {
  const { profile } = useSession();
  const router = useRouter();
  const toast = useToast();
  const summaries = useQuery({
    queryKey: qk.conversations,
    queryFn: () => listConversationSummaries(profile.id),
  });
  const { pending, run } = useAction();
  const [choices, setChoices] = useState<Profile[] | null>(null);

  async function startNewConversation() {
    const users = await run(async () => {
      const classrooms = await listMyClassrooms();
      return listMessageableUsers(classrooms.map((c) => c.id));
    });
    if (!users) return;
    const others = users.filter((u) => u.id !== profile.id).sort((a, b) => a.name.localeCompare(b.name));
    if (others.length === 0) toast("No classmates to message yet.");
    else setChoices(others);
  }

  return (
    <>
      <PageHeader title="Messages" />
      <Page>
        <QueryView query={summaries}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">No conversations yet.</p>
            ) : (
              <ul className="-mx-4">
                {list.map((s) => (
                  <li key={s.otherUserId}>
                    <ListItem
                      href={`/messages/${s.otherUserId}`}
                      leading={<Avatar name={s.otherUserName} color={classColorFor(s.otherUserId)} />}
                      title={s.otherUserName}
                      subtitle={s.lastMessage.body ?? `📎 ${s.lastMessage.file_name ?? "Attachment"}`}
                      trailing={
                        <time dateTime={s.lastMessage.created_at} className="shrink-0 text-xs text-ink-muted">
                          {fmtShortDate(s.lastMessage.created_at)}
                        </time>
                      }
                    />
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      </Page>
      <FabArea>
        <Fab
          icon={<MessageSquarePlus className="size-5" />}
          disabled={pending}
          onClick={() => void startNewConversation()}
        >
          New message
        </Fab>
      </FabArea>
      {choices && (
        <Modal title="New message" onClose={() => setChoices(null)}>
          <ul className="-mx-4">
            {choices.map((u) => (
              <li key={u.id}>
                <ListItem
                  leading={<Avatar name={u.name} src={u.avatar_url} color={classColorFor(u.id)} />}
                  title={u.name}
                  onClick={() => router.push(`/messages/${u.id}`)}
                />
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
