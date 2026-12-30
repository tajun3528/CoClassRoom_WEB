import { supabase } from "@/lib/supabase/client";
import type {
  BannerTheme,
  Classroom,
  ClassroomMaterial,
  ClassroomNotification,
  ClassroomPost,
  EnrolledStudent,
  Profile,
} from "@/lib/types";
import {
  UNIQUE_VIOLATION,
  deleteFile,
  errorCode,
  invokeFunction,
  rpc,
  signedUrl,
  single,
  unwrap,
  uploadFile,
} from "./core";

const joinCodeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const joinCodeLength = 6;

function generateJoinCode(): string {
  const values = crypto.getRandomValues(new Uint32Array(joinCodeLength));
  return Array.from(values, (v) => joinCodeAlphabet[v % joinCodeAlphabet.length]).join("");
}

/** Every classroom the caller teaches, co-teaches or is enrolled in (RLS does the filtering). */
export async function listMyClassrooms(): Promise<Classroom[]> {
  return unwrap(
    await supabase().from("classrooms").select("*").order("created_at", { ascending: false }),
  ) as Classroom[];
}

/** Name and photo of the given teachers, for the home screen's class cards. */
export async function teacherProfiles(teacherIds: string[]): Promise<Pick<Profile, "id" | "name" | "avatar_url">[]> {
  if (teacherIds.length === 0) return [];
  return unwrap(await supabase().from("profiles").select("id, name, avatar_url").in("id", teacherIds)) as Pick<
    Profile,
    "id" | "name" | "avatar_url"
  >[];
}

/** Sets the banner's drawing and color; null puts either back to automatic. Any of the class's teachers may. */
export async function setClassroomBanner(
  classroomId: string,
  theme: BannerTheme | null,
  color: string | null,
): Promise<Classroom> {
  return rpc<Classroom>("set_classroom_banner", { p_classroom_id: classroomId, p_theme: theme, p_color: color });
}

export async function getClassroom(id: string): Promise<Classroom> {
  return single(await supabase().from("classrooms").select("*").eq("id", id).limit(1), "Classroom not found.");
}

/** Creates a classroom, retrying with a fresh join code if one collides. */
export async function createClassroom(input: {
  title: string;
  subject: string | null;
  teacherId: string;
}): Promise<Classroom> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const result = await supabase()
      .from("classrooms")
      .insert([
        {
          title: input.title,
          subject: input.subject,
          teacher_id: input.teacherId,
          join_code: generateJoinCode(),
        },
      ])
      .select();
    if (result.error && errorCode(result.error) === UNIQUE_VIOLATION && attempt < 4) continue;
    return single(result, "Could not create the classroom.");
  }
  throw new Error("Could not generate a unique join code.");
}

export async function joinClassroomByCode(code: string): Promise<string> {
  return rpc<string>("join_classroom_by_code", { p_code: code });
}

export async function deleteClassroom(id: string): Promise<void> {
  unwrap(await supabase().from("classrooms").delete().eq("id", id));
}

export async function leaveClassroom(classroomId: string, studentId: string): Promise<void> {
  unwrap(
    await supabase().from("enrollments").delete().eq("classroom_id", classroomId).eq("student_id", studentId),
  );
}

export async function listPosts(classroomId: string): Promise<ClassroomPost[]> {
  return unwrap(
    await supabase()
      .from("posts")
      .select("*")
      .eq("classroom_id", classroomId)
      .order("created_at", { ascending: false }),
  ) as ClassroomPost[];
}

export async function createPost(classroomId: string, authorId: string, body: string): Promise<ClassroomPost> {
  return single(
    await supabase().from("posts").insert([{ classroom_id: classroomId, author_id: authorId, body }]).select(),
    "Could not create the post.",
  );
}

/**
 * Posts an in-app notification to the classroom and asks the push function to
 * fan it out to members' devices. Best-effort: a failure here should never
 * fail the post, quiz or assignment that triggered it.
 */
export async function notifyClassroom(classroomId: string, title: string, body: string): Promise<void> {
  try {
    unwrap(await supabase().from("notifications").insert([{ classroom_id: classroomId, title, body }]));
  } catch {
    // Ignored: see above.
  }
  try {
    // `url` is where a click on the notification opens (see public/sw.js).
    await invokeFunction("send-push-notification", {
      classroomId,
      title,
      body,
      data: { url: `/classroom/${classroomId}` },
    });
  } catch {
    // Ignored: push is optional (no devices, or Firebase not configured).
  }
}

export async function listMyNotifications(): Promise<ClassroomNotification[]> {
  return unwrap(
    await supabase().from("notifications").select("*").order("created_at", { ascending: false }).limit(100),
  ) as ClassroomNotification[];
}

export async function listMaterials(classroomId: string): Promise<ClassroomMaterial[]> {
  return unwrap(
    await supabase()
      .from("materials")
      .select("*")
      .eq("classroom_id", classroomId)
      .order("created_at", { ascending: false }),
  ) as ClassroomMaterial[];
}

export async function uploadMaterial(classroomId: string, uploadedBy: string, file: File): Promise<ClassroomMaterial> {
  const fileKey = await uploadFile("materials", `${classroomId}/${Date.now()}_${file.name}`, file);
  return single(
    await supabase()
      .from("materials")
      .insert([
        { classroom_id: classroomId, uploaded_by: uploadedBy, file_key: fileKey, file_url: fileKey, file_name: file.name },
      ])
      .select(),
    "Could not save the material.",
  );
}

/** Extracts a PDF's text server-side so AI question generation can use it. */
export async function extractMaterialText(materialId: string): Promise<void> {
  await invokeFunction("extract-material-text", { materialId });
}

export const getMaterialDownloadUrl = (fileKey: string) => signedUrl("materials", fileKey);

export async function deleteMaterial(id: string, fileKey: string): Promise<void> {
  await deleteFile("materials", fileKey);
  unwrap(await supabase().from("materials").delete().eq("id", id));
}

export async function listCoTeachers(classroomId: string): Promise<Profile[]> {
  const rows = unwrap(
    await supabase().from("classroom_teachers").select("teacher_id").eq("classroom_id", classroomId),
  ) as { teacher_id: string }[];
  if (rows.length === 0) return [];
  return unwrap(
    await supabase()
      .from("profiles")
      .select("*")
      .in(
        "id",
        rows.map((r) => r.teacher_id),
      ),
  ) as Profile[];
}

export async function addCoTeacher(classroomId: string, email: string): Promise<void> {
  await rpc("add_co_teacher_by_email", { p_classroom_id: classroomId, p_email: email });
}

export async function removeCoTeacher(classroomId: string, teacherId: string): Promise<void> {
  unwrap(
    await supabase()
      .from("classroom_teachers")
      .delete()
      .eq("classroom_id", classroomId)
      .eq("teacher_id", teacherId),
  );
}

export async function listEnrolledStudents(classroomId: string): Promise<EnrolledStudent[]> {
  const enrollments = unwrap(
    await supabase().from("enrollments").select("student_id, is_cr").eq("classroom_id", classroomId),
  ) as { student_id: string; is_cr: boolean | null }[];
  if (enrollments.length === 0) return [];
  const crById = new Map(enrollments.map((e) => [e.student_id, e.is_cr ?? false]));
  const profiles = unwrap(
    await supabase().from("profiles").select("*").in("id", [...crById.keys()]),
  ) as Profile[];
  return profiles.map((profile) => ({ profile, isCr: crById.get(profile.id) ?? false }));
}

export async function setClassRepresentative(classroomId: string, studentId: string, isCr: boolean): Promise<void> {
  unwrap(
    await supabase()
      .from("enrollments")
      .update({ is_cr: isCr })
      .eq("classroom_id", classroomId)
      .eq("student_id", studentId),
  );
}

export async function amIClassRepresentative(classroomId: string, studentId: string): Promise<boolean> {
  const rows = unwrap(
    await supabase()
      .from("enrollments")
      .select("is_cr")
      .eq("classroom_id", classroomId)
      .eq("student_id", studentId)
      .limit(1),
  ) as { is_cr: boolean | null }[];
  return rows[0]?.is_cr ?? false;
}
