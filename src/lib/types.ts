// Row shapes of the Supabase tables, matching the Flutter app's models
// (quiz_classroom/lib/models). Timestamps arrive as ISO strings.

export type UserRole = "teacher" | "student";
export type QuestionType = "mcq" | "true_false" | "short";
export type QuestionDifficulty = "easy" | "medium" | "hard";
export type QuizMode = "assigned" | "self_eval";
export type QuizSource = "manual" | "ai";

export interface Profile {
  id: string;
  role: UserRole;
  name: string;
  avatar_url: string | null;
  phone: string | null;
  bio: string | null;
}

/** The drawings a class banner can show. */
export type BannerTheme = "science" | "math" | "language" | "computer" | "social" | "arts" | "general";

export interface Classroom {
  id: string;
  title: string;
  subject: string | null;
  teacher_id: string;
  join_code: string | null;
  created_at: string;
  /** Picked by a teacher; null means chosen from the title and subject. */
  banner_theme: BannerTheme | null;
  /** `#RRGGBB` picked by a teacher; null means `classColorFor(id)`. */
  banner_color: string | null;
}

export interface ClassroomPost {
  id: string;
  classroom_id: string;
  author_id: string;
  body: string | null;
  attachment_url: string | null;
  created_at: string;
}

export interface ClassroomMaterial {
  id: string;
  classroom_id: string;
  uploaded_by: string;
  file_url: string;
  file_key: string;
  /** As uploaded; null for files from before it was stored (see `filenameOf`). */
  file_name: string | null;
  extracted_text: string | null;
  created_at: string;
}

export interface ClassroomNotification {
  id: string;
  classroom_id: string;
  title: string;
  body: string | null;
  created_at: string;
}

export interface EnrolledStudent {
  profile: Profile;
  isCr: boolean;
}

export interface Quiz {
  id: string;
  classroom_id: string | null;
  creator_id: string;
  title: string;
  mode: QuizMode;
  source: QuizSource;
  duration_min: number | null;
  due_at: string | null;
  is_published: boolean;
  created_at: string;
}

export interface Question {
  id: string;
  quiz_id: string;
  type: QuestionType;
  body: string;
  options: string[] | null;
  correct_answer: string | null;
  explanation: string | null;
  difficulty: QuestionDifficulty | null;
  topic: string | null;
  order_index: number;
}

/** A question being written or reviewed, before (or instead of) it's saved. */
export interface QuestionDraft {
  type: QuestionType;
  body: string;
  options: string[] | null;
  correct_answer: string;
  explanation: string | null;
  difficulty: QuestionDifficulty | null;
  topic: string | null;
}

export interface Attempt {
  id: string;
  quiz_id: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  score: number | null;
}

export interface QuizAnswer {
  id: string;
  attempt_id: string;
  question_id: string;
  response: string | null;
  is_correct: boolean | null;
}

export interface Rubric {
  id: string;
  quiz_id: string;
  criterion: string;
  max_points: number;
  order_index: number;
}

export interface TopicStat {
  topic: string;
  total: number;
  correct: number;
}

export interface GradableAttempt {
  attempt: Attempt;
  studentName: string;
}

export interface Assignment {
  id: string;
  classroom_id: string;
  creator_id: string;
  title: string;
  instructions: string | null;
  points: number;
  due_at: string | null;
  is_published: boolean;
  file_key: string | null;
  file_name: string | null;
  created_at: string;
}

export interface AssignmentSubmission {
  id: string;
  assignment_id: string;
  student_id: string;
  text_response: string | null;
  file_url: string | null;
  file_key: string | null;
  /** As uploaded; null for files from before it was stored. */
  file_name: string | null;
  submitted_at: string | null;
  grade: number | null;
  feedback: string | null;
  created_at: string;
}

export interface GradableSubmission {
  submission: AssignmentSubmission;
  studentName: string;
}

export interface Team {
  id: string;
  classroom_id: string;
  name: string;
  task_title: string | null;
  task_description: string | null;
  due_at: string | null;
  file_key: string | null;
  file_name: string | null;
  created_by: string;
  created_at: string;
}

export interface TeamWithMembers {
  team: Team;
  members: Profile[];
}

export interface TeamSubmission {
  id: string;
  team_id: string;
  classroom_id: string;
  submitted_by: string;
  text_response: string | null;
  file_key: string | null;
  file_name: string | null;
  submitted_at: string | null;
  grade: number | null;
  feedback: string | null;
  created_at: string;
}

export interface GradableTeamSubmission {
  submission: TeamSubmission;
  teamName: string;
  memberNames: string[];
}

/** Shared shape of classroom, team and direct messages. */
export interface ChatMessage {
  id: string;
  sender_id: string;
  body: string | null;
  file_key: string | null;
  file_name: string | null;
  content_type: string | null;
  created_at: string;
}

export interface ClassroomMessage extends ChatMessage {
  classroom_id: string;
}

export interface TeamMessage extends ChatMessage {
  team_id: string;
  classroom_id: string;
}

export interface DirectMessage extends ChatMessage {
  recipient_id: string;
}

export interface ConversationSummary {
  otherUserId: string;
  otherUserName: string;
  lastMessage: DirectMessage;
}

/** One quiz or assignment flattened across all of the caller's classrooms. */
export interface DueClasswork {
  classroomId: string;
  classroomTitle: string;
  id: string;
  title: string;
  dueAt: string | null;
  isQuiz: boolean;
  isPublished: boolean;
  /** Set when the teacher-facing destination isn't the builder screen. */
  routeOverride?: string;
}
