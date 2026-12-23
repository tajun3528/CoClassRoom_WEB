import { supabase } from "@/lib/supabase/client";
import type { GradableTeamSubmission, Profile, Team, TeamSubmission, TeamWithMembers } from "@/lib/types";
import { nowIso, rpc, signedUrl, single, unwrap, uploadFile } from "./core";

/** The classroom's teams in creation order, each with its member profiles. */
export async function listTeams(classroomId: string): Promise<TeamWithMembers[]> {
  const teams = unwrap(
    await supabase().from("teams").select("*").eq("classroom_id", classroomId).order("created_at", { ascending: true }),
  ) as Team[];
  if (teams.length === 0) return [];

  const memberRows = unwrap(
    await supabase().from("team_members").select("team_id, student_id").eq("classroom_id", classroomId),
  ) as { team_id: string; student_id: string }[];

  const studentIds = [...new Set(memberRows.map((r) => r.student_id))];
  const profilesById = new Map<string, Profile>();
  if (studentIds.length > 0) {
    const profiles = unwrap(await supabase().from("profiles").select("*").in("id", studentIds)) as Profile[];
    profiles.forEach((p) => profilesById.set(p.id, p));
  }

  return teams.map((team) => ({
    team,
    members: memberRows
      .filter((r) => r.team_id === team.id)
      .map((r) => profilesById.get(r.student_id))
      .filter((p): p is Profile => p !== undefined),
  }));
}

export async function createTeam(classroomId: string, name: string, createdBy: string): Promise<Team> {
  return single(
    await supabase().from("teams").insert([{ classroom_id: classroomId, name, created_by: createdBy }]).select(),
    "Could not create the team.",
  );
}

export async function renameTeam(id: string, name: string): Promise<void> {
  unwrap(await supabase().from("teams").update({ name }).eq("id", id));
}

export async function setTeamTask(
  id: string,
  values: { task_title: string | null; task_description: string | null; due_at: string | null },
): Promise<void> {
  unwrap(await supabase().from("teams").update(values).eq("id", id));
}

export async function deleteTeam(id: string): Promise<void> {
  unwrap(await supabase().from("teams").delete().eq("id", id));
}

/** Fails with a unique violation if the student is already on another team in the class. */
export async function addMember(teamId: string, classroomId: string, studentId: string): Promise<void> {
  unwrap(
    await supabase().from("team_members").insert([{ team_id: teamId, classroom_id: classroomId, student_id: studentId }]),
  );
}

export async function removeMember(teamId: string, studentId: string): Promise<void> {
  unwrap(await supabase().from("team_members").delete().eq("team_id", teamId).eq("student_id", studentId));
}

export async function uploadTeamMaterial(classroomId: string, file: File): Promise<string> {
  return uploadFile("materials", `${classroomId}/${Date.now()}_${file.name}`, file);
}

export async function attachMaterial(id: string, fileKey: string, fileName: string): Promise<void> {
  unwrap(await supabase().from("teams").update({ file_key: fileKey, file_name: fileName }).eq("id", id));
}

export async function removeMaterial(id: string): Promise<void> {
  unwrap(await supabase().from("teams").update({ file_key: null, file_name: null }).eq("id", id));
}

export const getMaterialDownloadUrl = (fileKey: string) => signedUrl("materials", fileKey);

export async function getSubmission(teamId: string): Promise<TeamSubmission | null> {
  const rows = unwrap(
    await supabase().from("team_submissions").select("*").eq("team_id", teamId).limit(1),
  ) as TeamSubmission[];
  return rows[0] ?? null;
}

export async function submitReport(input: {
  teamId: string;
  classroomId: string;
  submittedBy: string;
  textResponse: string | null;
  fileKey: string | null;
  fileName: string | null;
}): Promise<void> {
  unwrap(
    await supabase()
      .from("team_submissions")
      .insert([
        {
          team_id: input.teamId,
          classroom_id: input.classroomId,
          submitted_by: input.submittedBy,
          text_response: input.textResponse,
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
      .from("team_submissions")
      .update({
        text_response: input.textResponse,
        file_key: input.fileKey,
        file_name: input.fileName,
        submitted_at: nowIso(),
      })
      .eq("id", id),
  );
}

export async function uploadSubmissionFile(teamId: string, file: File): Promise<string> {
  return uploadFile("team-submissions", `${teamId}/${Date.now()}_${file.name}`, file);
}

export const getSubmissionDownloadUrl = (fileKey: string) => signedUrl("team-submissions", fileKey);

export async function listSubmissionsForGrading(classroomId: string): Promise<GradableTeamSubmission[]> {
  const teams = await listTeams(classroomId);
  const teamsById = new Map(teams.map((t) => [t.team.id, t]));
  const rows = unwrap(
    await supabase().from("team_submissions").select("*").eq("classroom_id", classroomId),
  ) as TeamSubmission[];
  return rows.flatMap((submission) => {
    const entry = teamsById.get(submission.team_id);
    if (!entry) return [];
    return [{ submission, teamName: entry.team.name, memberNames: entry.members.map((m) => m.name) }];
  });
}

export async function gradeSubmission(submissionId: string, grade: number, feedback: string | null): Promise<void> {
  await rpc("grade_team_submission", { p_submission_id: submissionId, p_grade: grade, p_feedback: feedback });
}
