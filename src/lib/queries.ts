"use client";

import { useQuery } from "@tanstack/react-query";
import * as assignmentApi from "./api/assignment";
import * as chatApi from "./api/chat";
import * as classroomApi from "./api/classroom";
import * as quizApi from "./api/quiz";
import * as teamApi from "./api/team";

/** Query keys, one per Flutter provider, so screens can invalidate each other's data. */
export const qk = {
  classrooms: ["classrooms"],
  classroom: (id: string) => ["classroom", id],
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

/** How often chats poll for new messages, as in the Flutter app. */
export const CHAT_POLL_MS = 3000;

export const useClassrooms = () =>
  useQuery({ queryKey: qk.classrooms, queryFn: classroomApi.listMyClassrooms });

export const useClassroom = (id: string) =>
  useQuery({ queryKey: qk.classroom(id), queryFn: () => classroomApi.getClassroom(id) });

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
