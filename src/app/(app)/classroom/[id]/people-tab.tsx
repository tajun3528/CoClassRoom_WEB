"use client";

import { MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth";
import { Menu } from "@/components/overlay";
import { Avatar, ButtonLink, CenteredSpinner, ErrorText, IconButton, SectionTitle } from "@/components/ui";
import { setClassRepresentative } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useCoTeachers, useStudents } from "@/lib/queries";
import type { Profile } from "@/lib/types";
import { classColorFor, withAlpha } from "@/lib/utils";

export function PeopleTab({ classroomId }: { classroomId: string }) {
  const { profile: me, isTeacher } = useSession();
  const teachers = useCoTeachers(classroomId);
  const students = useStudents(classroomId);
  const invalidate = useInvalidate();
  const { run } = useAction();

  async function toggleCr(studentId: string, isCr: boolean) {
    await run(() => setClassRepresentative(classroomId, studentId, !isCr));
    void invalidate(qk.students(classroomId));
  }

  return (
    <div className="mx-auto max-w-3xl p-4 pb-28">
      <SectionTitle
        action={
          isTeacher && (
            <ButtonLink variant="text" href={`/classroom/${classroomId}/teachers`}>
              Manage
            </ButtonLink>
          )
        }
      >
        Teachers
      </SectionTitle>
      {teachers.error ? (
        <ErrorText error={teachers.error} />
      ) : !teachers.data ? (
        <CenteredSpinner className="py-6" />
      ) : (
        <ul>
          {teachers.data.map((t) => (
            <PersonRow key={t.id} person={t} myId={me.id} />
          ))}
        </ul>
      )}

      <div className="mt-8">
        <SectionTitle action={isTeacher && <span className="text-xs text-ink-muted">Tap ⋮ to set CR</span>}>
          Students
        </SectionTitle>
      </div>
      {students.error ? (
        <ErrorText error={students.error} />
      ) : !students.data ? (
        <CenteredSpinner className="py-6" />
      ) : students.data.length === 0 ? (
        <p className="p-4 text-ink-muted">No students enrolled yet.</p>
      ) : (
        <ul>
          {students.data.map((s) => (
            <PersonRow
              key={s.profile.id}
              person={s.profile}
              myId={me.id}
              isCr={s.isCr}
              onToggleCr={isTeacher && s.profile.id !== me.id ? () => void toggleCr(s.profile.id, s.isCr) : undefined}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function PersonRow({
  person,
  myId,
  isCr = false,
  onToggleCr,
}: {
  person: Profile;
  myId: string;
  isCr?: boolean;
  onToggleCr?: () => void;
}) {
  const router = useRouter();
  const color = classColorFor(person.id);
  return (
    <li className="flex items-center gap-4 py-2">
      <Avatar name={person.name} src={person.avatar_url} color={color} />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate">{person.name}</span>
        {isCr && (
          <span
            className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
            style={{ backgroundColor: withAlpha(color, 0.15), color }}
          >
            CR
          </span>
        )}
      </div>
      {person.id !== myId && (
        <IconButton label={`Message ${person.name}`} onClick={() => router.push(`/messages/${person.id}`)}>
          <MessageCircle className="size-5" />
        </IconButton>
      )}
      {onToggleCr && (
        <Menu
          label={`Options for ${person.name}`}
          items={[{ label: isCr ? "Remove CR" : "Make Class Representative (CR)", onSelect: onToggleCr }]}
        />
      )}
    </li>
  );
}
