"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ClipboardList, FileQuestion } from "lucide-react";
import { useSession } from "@/components/auth";
import { Avatar, Card, CenteredSpinner, ErrorText, ListItem } from "@/components/ui";
import { listAssignments } from "@/lib/api/assignment";
import { listQuizzes } from "@/lib/api/quiz";
import { qk } from "@/lib/queries";
import { classColorFor, compareIso, fmtDate } from "@/lib/utils";

interface ClassworkItem {
  id: string;
  title: string;
  subtitle: string;
  isPublished: boolean;
  createdAt: string;
  isQuiz: boolean;
}

export function ClassworkTab({ classroomId }: { classroomId: string }) {
  const { isTeacher } = useSession();
  const quizzes = useQuery({ queryKey: qk.quizzes(classroomId), queryFn: () => listQuizzes(classroomId) });
  const assignments = useQuery({
    queryKey: qk.assignments(classroomId),
    queryFn: () => listAssignments(classroomId),
  });

  if (quizzes.error || assignments.error) return <ErrorText error={quizzes.error ?? assignments.error} />;
  if (!quizzes.data || !assignments.data) return <CenteredSpinner />;

  const items: ClassworkItem[] = [
    ...quizzes.data
      .filter((q) => isTeacher || q.is_published)
      .map((q) => ({
        id: q.id,
        title: q.title,
        subtitle: [q.duration_min != null ? `${q.duration_min} min quiz` : "Quiz", q.due_at && `due ${fmtDate(q.due_at)}`]
          .filter(Boolean)
          .join(" · "),
        isPublished: q.is_published,
        createdAt: q.created_at,
        isQuiz: true,
      })),
    ...assignments.data
      .filter((a) => isTeacher || a.is_published)
      .map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: [`${a.points} points`, a.due_at && `due ${fmtDate(a.due_at)}`].filter(Boolean).join(" · "),
        isPublished: a.is_published,
        createdAt: a.created_at,
        isQuiz: false,
      })),
  ].sort((a, b) => compareIso(b.createdAt, a.createdAt));

  if (items.length === 0) {
    return (
      <p className="py-28 text-center text-ink-muted">
        {isTeacher ? "No classwork yet." : "No classwork assigned yet."}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3 p-3 pb-28">
      {items.map((item) => {
        const color = classColorFor(item.id);
        const Icon = item.isQuiz ? FileQuestion : ClipboardList;
        const href = item.isQuiz
          ? isTeacher
            ? `/quiz/${item.id}/build`
            : `/quiz/${item.id}/attempt`
          : isTeacher
            ? `/assignment/${item.id}/build`
            : `/assignment/${item.id}/submit`;
        return (
          <Card key={item.id}>
            <ListItem
              href={href}
              leading={
                <Avatar color={color}>
                  <Icon className="size-5" />
                </Avatar>
              }
              title={item.title}
              subtitle={[item.subtitle, isTeacher && (item.isPublished ? "Published" : "Draft")]
                .filter(Boolean)
                .join(" · ")}
              trailing={<ChevronRight className="size-5 text-ink-muted" aria-hidden />}
            />
          </Card>
        );
      })}
    </div>
  );
}
