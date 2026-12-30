"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/chrome";
import { PushSettings } from "@/components/push";
import { Avatar, ListItem, Page, QueryView } from "@/components/ui";
import { listMyNotifications } from "@/lib/api/classroom";
import { qk, useClassrooms } from "@/lib/queries";
import { fmtShortDateTime } from "@/lib/utils";

export default function NotificationsPage() {
  const notifications = useQuery({ queryKey: qk.notifications, queryFn: listMyNotifications });
  const classrooms = useClassrooms();
  const titlesById = new Map((classrooms.data ?? []).map((c) => [c.id, c.title]));

  return (
    <>
      <PageHeader title="Notifications" />
      <Page>
        <PushSettings />
        <QueryView query={notifications}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">No notifications yet.</p>
            ) : (
              <ul className="-mx-4">
                {list.map((n) => (
                  <li key={n.id}>
                    <ListItem
                      href={`/classroom/${n.classroom_id}`}
                      leading={
                        <Avatar>
                          <Bell className="size-5" />
                        </Avatar>
                      }
                      title={n.title}
                      subtitle={[titlesById.get(n.classroom_id), n.body].filter(Boolean).join(" · ")}
                      trailing={
                        <time dateTime={n.created_at} className="shrink-0 text-xs text-ink-muted">
                          {fmtShortDateTime(n.created_at)}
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
    </>
  );
}
