"use client";

import { ChevronRight, Settings, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { useSession } from "@/components/auth";
import { Avatar, Card, QueryView } from "@/components/ui";
import { useTeams } from "@/lib/queries";
import { classColorFor, fmtDateTime, isOverdue, plural } from "@/lib/utils";

export function TeamsTab({ classroomId, canManage }: { classroomId: string; canManage: boolean }) {
  const { profile } = useSession();
  const teams = useTeams(classroomId);

  return (
    <QueryView query={teams}>
      {(list) =>
        list.length === 0 ? (
          <p className="py-28 text-center text-ink-muted">
            {canManage ? "No teams yet. Tap create to split up the class." : "No teams yet."}
          </p>
        ) : (
          <div className="mx-auto max-w-3xl space-y-3 p-3 pb-28">
            {list.map(({ team, members }) => {
              const color = classColorFor(team.id);
              const isMyTeam = members.some((m) => m.id === profile.id);
              const manageHref = `/classroom/${classroomId}/team/${team.id}`;
              const href = isMyTeam ? `${manageHref}/workspace` : canManage ? manageHref : undefined;
              const subtitle = [
                team.task_title,
                team.due_at && `due ${fmtDateTime(team.due_at)}`,
                `${plural(members.length, "member")}${members.length ? `: ${members.map((m) => m.name).join(", ")}` : ""}`,
              ]
                .filter(Boolean)
                .join(" · ");
              const body = (
                <>
                  <Avatar color={color}>
                    <Users className="size-5" />
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px]">{team.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{subtitle}</p>
                  </div>
                </>
              );
              return (
                <Card key={team.id} className="flex items-center gap-2 px-4 py-3">
                  {href ? (
                    <Link href={href} className="flex min-w-0 flex-1 items-center gap-4 hover:opacity-80">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-4">{body}</div>
                  )}
                  {isOverdue(team.due_at) && (
                    <TriangleAlert className="size-5 shrink-0 text-[#ff5252]" aria-label="Past due" />
                  )}
                  {canManage && (
                    <Link
                      href={manageHref}
                      aria-label="Manage team"
                      title="Manage team"
                      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-black/5"
                    >
                      <Settings className="size-5" />
                    </Link>
                  )}
                  {href && <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />}
                </Card>
              );
            })}
          </div>
        )
      }
    </QueryView>
  );
}
