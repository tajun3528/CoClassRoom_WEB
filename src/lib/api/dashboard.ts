import type { DueClasswork, Profile } from "@/lib/types";
import { compareIso } from "@/lib/utils";
import { getMySubmission, listAssignments, listSubmissionsForGrading } from "./assignment";
import { listMyClassrooms } from "./classroom";
import { listAttemptsForQuiz, listQuizzes } from "./quiz";

/**
 * Every published quiz and assignment with a due date, across all of the
 * caller's classrooms, soonest first. Feeds the Calendar screen.
 */
export async function listUpcomingDueItems(): Promise<DueClasswork[]> {
  const classrooms = await listMyClassrooms();
  const items: DueClasswork[] = [];
  for (const classroom of classrooms) {
    const [quizzes, assignments] = await Promise.all([listQuizzes(classroom.id), listAssignments(classroom.id)]);
    const base = { classroomId: classroom.id, classroomTitle: classroom.title, isPublished: true };
    for (const q of quizzes) {
      if (q.is_published && q.due_at) items.push({ ...base, id: q.id, title: q.title, dueAt: q.due_at, isQuiz: true });
    }
    for (const a of assignments) {
      if (a.is_published && a.due_at) items.push({ ...base, id: a.id, title: a.title, dueAt: a.due_at, isQuiz: false });
    }
  }
  return items.sort((x, y) => compareIso(x.dueAt!, y.dueAt!));
}

/**
 * Student: published classwork they haven't finished yet.
 * Teacher: assignments with ungraded submissions, and unpublished quizzes.
 * The per-item lookups are fine at this app's scale.
 */
export async function listTodos(profile: Profile): Promise<DueClasswork[]> {
  const classrooms = await listMyClassrooms();
  const todos: DueClasswork[] = [];

  for (const classroom of classrooms) {
    const base = { classroomId: classroom.id, classroomTitle: classroom.title };
    const [quizzes, assignments] = await Promise.all([listQuizzes(classroom.id), listAssignments(classroom.id)]);

    if (profile.role === "student") {
      for (const q of quizzes.filter((q) => q.is_published)) {
        const attempts = await listAttemptsForQuiz(q.id);
        const done = attempts.some((a) => a.student_id === profile.id && a.submitted_at != null);
        if (!done) {
          todos.push({ ...base, id: q.id, title: q.title, dueAt: q.due_at, isQuiz: true, isPublished: true });
        }
      }
      for (const a of assignments.filter((a) => a.is_published)) {
        const submission = await getMySubmission(a.id, profile.id);
        if (!submission) {
          todos.push({ ...base, id: a.id, title: a.title, dueAt: a.due_at, isQuiz: false, isPublished: true });
        }
      }
    } else {
      for (const a of assignments) {
        const submissions = await listSubmissionsForGrading(a.id);
        if (submissions.some((s) => s.submission.grade == null)) {
          todos.push({
            ...base,
            id: a.id,
            title: `${a.title} — ungraded submissions`,
            dueAt: a.due_at,
            isQuiz: false,
            isPublished: a.is_published,
            routeOverride: `/assignment/${a.id}/submissions`,
          });
        }
      }
      for (const q of quizzes.filter((q) => !q.is_published)) {
        todos.push({
          ...base,
          id: q.id,
          title: `${q.title} — draft, not published`,
          dueAt: q.due_at,
          isQuiz: true,
          isPublished: false,
        });
      }
    }
  }

  return todos.sort((x, y) => {
    if (x.dueAt == null && y.dueAt == null) return 0;
    if (x.dueAt == null) return 1;
    if (y.dueAt == null) return -1;
    return compareIso(x.dueAt, y.dueAt);
  });
}
