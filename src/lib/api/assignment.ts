import { supabase } from "@/lib/supabase/client";
import type { Assignment, AssignmentSubmission, GradableSubmission } from "@/lib/types";
import { nowIso, profileNames, rpc, signedUrl, single, unwrap, uploadFile } from "./core";

export async function listAssignments(classroomId: string): Promise<Assignment[]> {
  return unwrap(
    await supabase()
      .from("assignments")
      .select("*")
      .eq("classroom_id", classroomId)
      .order("created_at", { ascending: false }),
  ) as Assignment[];
}

export async function getAssignment(id: string): Promise<Assignment> {
  return single(await supabase().from("assignments").select("*").eq("id", id).limit(1), "Assignment not found.");
}

export async function createAssignment(input: {
  classroomId: string;
  creatorId: string;
  title: string;
  points: number;
}): Promise<Assignment> {
  return single(
    await supabase()
      .from("assignments")
      .insert([
        {
          classroom_id: input.classroomId,
          creator_id: input.creatorId,
          title: input.title,
          instructions: null,
          points: input.points,
          due_at: null,
        },
      ])
      .select(),
    "Could not create the assignment.",
  );
}

export async function updateAssignment(
  id: string,
  values: { title: string; instructions: string | null; points: number; due_at: string | null },
): Promise<void> {
  unwrap(await supabase().from("assignments").update(values).eq("id", id));
}

export async function publishAssignment(id: string): Promise<void> {
  unwrap(await supabase().from("assignments").update({ is_published: true }).eq("id", id));
}

export async function uploadAssignmentMaterial(classroomId: string, file: File): Promise<string> {
  return uploadFile("materials", `${classroomId}/${Date.now()}_${file.name}`, file);
}

export async function attachMaterial(id: string, fileKey: string, fileName: string): Promise<void> {
  unwrap(await supabase().from("assignments").update({ file_key: fileKey, file_name: fileName }).eq("id", id));
}

export async function removeMaterial(id: string): Promise<void> {
  unwrap(await supabase().from("assignments").update({ file_key: null, file_name: null }).eq("id", id));
}

export const getMaterialDownloadUrl = (fileKey: string) => signedUrl("materials", fileKey);

export async function deleteAssignment(id: string): Promise<void> {
  unwrap(await supabase().from("assignments").delete().eq("id", id));
}

export async function getMySubmission(assignmentId: string, studentId: string): Promise<AssignmentSubmission | null> {
  const rows = unwrap(
    await supabase()
      .from("assignment_submissions")
      .select("*")
      .eq("assignment_id", assignmentId)
      .eq("student_id", studentId)
      .limit(1),
  ) as AssignmentSubmission[];
  return rows[0] ?? null;
}

export async function submitAssignment(input: {
  assignmentId: string;
  studentId: string;
  textResponse: string | null;
  fileKey: string | null;
  fileName: string | null;
}): Promise<void> {
  unwrap(
    await supabase()
      .from("assignment_submissions")
      .insert([
        {
          assignment_id: input.assignmentId,
          student_id: input.studentId,
          text_response: input.textResponse,
          file_url: input.fileKey,
          file_key: input.fileKey,
          file_name: input.fileName,
          submitted_at: nowIso(),
        },
      ]),
  );
}

export async function updateSubmission(
  id: string,
  input: { textResponse: string | null; fileKey: string | null; fileName: string | null },
): Promise<void> {
  unwrap(
    await supabase()
      .from("assignment_submissions")
      .update({
        text_response: input.textResponse,
        file_url: input.fileKey,
        file_key: input.fileKey,
        file_name: input.fileName,
        submitted_at: nowIso(),
      })
      .eq("id", id),
  );
}

export async function uploadSubmissionFile(assignmentId: string, studentId: string, file: File): Promise<string> {
  return uploadFile("submissions", `${assignmentId}/${studentId}/${Date.now()}_${file.name}`, file);
}

export const getSubmissionDownloadUrl = (fileKey: string) => signedUrl("submissions", fileKey);

export async function listSubmissionsForGrading(assignmentId: string): Promise<GradableSubmission[]> {
  const rows = unwrap(
    await supabase().from("assignment_submissions").select("*").eq("assignment_id", assignmentId),
  ) as AssignmentSubmission[];
  if (rows.length === 0) return [];
  const names = await profileNames(rows.map((r) => r.student_id));
  return rows.map((submission) => ({
    submission,
    studentName: names.get(submission.student_id) ?? "Unknown student",
  }));
}

export async function gradeSubmission(submissionId: string, grade: number, feedback: string | null): Promise<void> {
  await rpc("grade_submission", { p_submission_id: submissionId, p_grade: grade, p_feedback: feedback });
}
