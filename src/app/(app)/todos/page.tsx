"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/components/auth";
import { PageHeader } from "@/components/chrome";
import { DueItemCard } from "@/components/due-item";
import { Page, QueryView } from "@/components/ui";
import { listTodos } from "@/lib/api/dashboard";
import { qk } from "@/lib/queries";
import { fmtDate } from "@/lib/utils";

export default function TodosPage() {
  const { profile, isTeacher } = useSession();
  const todos = useQuery({ queryKey: qk.todos, queryFn: () => listTodos(profile) });

  return (
    <>
      <PageHeader title="To-do" />
      <Page>
        <QueryView query={todos}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">
                {isTeacher ? "You're all caught up on grading." : "You're all caught up!"}
              </p>
            ) : (
              <div className="space-y-3">
                {list.map((item) => (
                  <DueItemCard
                    key={`${item.isQuiz ? "quiz" : "assignment"}-${item.id}`}
                    item={item}
                    subtitle={[item.classroomTitle, item.dueAt && `due ${fmtDate(item.dueAt)}`]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ))}
              </div>
            )
          }
        </QueryView>
      </Page>
    </>
  );
}
