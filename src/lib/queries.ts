"use client";

import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import * as assignmentApi from "./api/assignment";
import * as chatApi from "./api/chat";
import * as classroomApi from "./api/classroom";
import * as quizApi from "./api/quiz";
import * as teamApi from "./api/team";
import type { Classroom } from "./types";

/** Query keys, one per Flutter provider, so screens can invalidate each other's data. */
export const qk = {
  classrooms: ["classrooms"],
  classroom: (id: string) => ["classroom", id],
  teacherProfiles: (teacherIds: string[]) => ["teacherProfiles", ...teacherIds],
  posts: (classroomId: string) => ["posts", classroomId],
  materials: (classroomId: string) => ["materials", classroomId],
  coTeachers: (classroomId: string) => ["coTeachers", classroomId],
  students: (classroomId: string) => ["students", classroomId],
  isCr: (classroomId: string, studentId: string) => ["isCr", classroomId, studentId],
  notifications: ["notifications"],

  quizzes: (classroomId: string) => ["quizzes", classroomId],
  quiz: (id: string) => ["quiz", id],
  builderQuestions: (quizId: string) => ["builderQuestions", quizId],
  reviewQuestions: (quizId: string) => ["reviewQuestions", quizId],
  rubrics: (quizId: string) => ["rubrics", quizId],
  attempt: (id: string) => ["attempt", id],
  attemptAnswers: (attemptId: string) => ["attemptAnswers", attemptId],
  gradableAttempts: (quizId: string) => ["gradableAttempts", quizId],
  quizSession: (quizId: string) => ["quizSession", quizId],
  selfEvalQuizzes: (creatorId: string) => ["selfEvalQuizzes", creatorId],
  topicStats: ["topicStats"],

  assignments: (classroomId: string) => ["assignments", classroomId],
  assignment: (id: string) => ["assignment", id],
  mySubmission: (assignmentId: string, studentId: string) => ["mySubmission", assignmentId, studentId],
  gradableSubmissions: (assignmentId: string) => ["gradableSubmissions", assignmentId],

  teams: (classroomId: string) => ["teams", classroomId],
  teamSubmission: (teamId: string) => ["teamSubmission", teamId],
  gradableTeamSubmissions: (classroomId: string) => ["gradableTeamSubmissions", classroomId],

  classroomMessages: (classroomId: string) => ["classroomMessages", classroomId],
  teamMessages: (teamId: string) => ["teamMessages", teamId],
  conversation: (otherUserId: string) => ["conversation", otherUserId],
  conversations: ["conversations"],
  attachmentUrl: (fileKey: string) => ["attachmentUrl", fileKey],
  profileName: (userId: string) => ["profileName", userId],

  upcoming: ["upcoming"],
  todos: ["todos"],
  oauthProviders: ["oauthProviders"],
} as const;

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/**
 * How long each kind of data stays fresh. While it is fresh, a screen that
 * mounts or a window that regains focus shows it without refetching. Edits
 * made in this browser still refresh it at once through `useInvalidate`, so
 * these times only bound how long other people's edits take to appear.
 *
 * Keys match by prefix, and a `staleTime` passed at a call site wins. Data not
 * listed here refetches on every mount, like the Flutter app: chats,
 * notifications, to-dos and the calendar, attempts, submissions and grades.
 */
export const freshness: ReadonlyArray<readonly [QueryKey, number]> = [
  // Lists that teachers and classmates add to. Kept short so a new post, quiz
  // or member shows up soon after the notification that announces it.
  [["classrooms"], 30 * SECOND],
  [["posts"], 30 * SECOND],
  [["materials"], 30 * SECOND],
  [["quizzes"], 30 * SECOND],
  [["assignments"], 30 * SECOND],
  [["assignment"], 30 * SECOND], // Students watch its due date, which teachers may extend.
  [["teams"], 30 * SECOND],
  [["students"], 30 * SECOND],
  [["coTeachers"], 30 * SECOND],

  // Details a teacher sets up once and rarely changes afterwards.
  [["classroom"], 5 * MINUTE],
  [["teacherProfiles"], 5 * MINUTE],
  [["quiz"], 5 * MINUTE],
  [["builderQuestions"], 5 * MINUTE],
  [["reviewQuestions"], 5 * MINUTE],
  [["rubrics"], 5 * MINUTE],

  // Project configuration, which only changes on a redeploy.
  [["oauthProviders"], Infinity],
];

/** How often chats poll for new messages, as in the Flutter app. */
export const CHAT_POLL_MS = 3000;

export const useClassrooms = () =>
  useQuery({ queryKey: qk.classrooms, queryFn: classroomApi.listMyClassrooms });

export function useClassroom(id: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: qk.classroom(id),
    queryFn: () => classroomApi.getClassroom(id),
    // Coming from the home screen, show its copy at once instead of a blank banner.
    placeholderData: () => client.getQueryData<Classroom[]>(qk.classrooms)?.find((c) => c.id === id),
  });
}

export const useCoTeachers = (classroomId: string) =>
  useQuery({ queryKey: qk.coTeachers(classroomId), queryFn: () => classroomApi.listCoTeachers(classroomId) });

export const useStudents = (classroomId: string) =>
  useQuery({ queryKey: qk.students(classroomId), queryFn: () => classroomApi.listEnrolledStudents(classroomId) });

export const useQuiz = (id: string) => useQuery({ queryKey: qk.quiz(id), queryFn: () => quizApi.getQuiz(id) });

export const useBuilderQuestions = (quizId: string) =>
  useQuery({ queryKey: qk.builderQuestions(quizId), queryFn: () => quizApi.listQuestionsForBuilder(quizId) });

export const useReviewQuestions = (quizId: string) =>
  useQuery({ queryKey: qk.reviewQuestions(quizId), queryFn: () => quizApi.listQuestionsReview(quizId) });

export const useAttempt = (id: string) =>
  useQuery({ queryKey: qk.attempt(id), queryFn: () => quizApi.getAttempt(id) });

export const useAttemptAnswers = (attemptId: string) =>
  useQuery({ queryKey: qk.attemptAnswers(attemptId), queryFn: () => quizApi.listAnswersForAttempt(attemptId) });

export const useAssignment = (id: string) =>
  useQuery({ queryKey: qk.assignment(id), queryFn: () => assignmentApi.getAssignment(id) });

export const useTeams = (classroomId: string) =>
  useQuery({ queryKey: qk.teams(classroomId), queryFn: () => teamApi.listTeams(classroomId) });

/** A short-lived link to a chat attachment, reused for most of its hour. */
export const useAttachmentUrl = (fileKey: string) =>
  useQuery({
    queryKey: qk.attachmentUrl(fileKey),
    queryFn: () => chatApi.getAttachmentUrl(fileKey),
    staleTime: 50 * 60 * 1000,
  });
