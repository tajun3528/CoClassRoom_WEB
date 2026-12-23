"use client";

import { CircleMinus, User, UserPlus } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/chrome";
import { FormModal, useToast } from "@/components/overlay";
import { Card, Fab, FabArea, IconButton, ListItem, Page, QueryView, TextField } from "@/components/ui";
import { addCoTeacher, removeCoTeacher } from "@/lib/api/classroom";
import { useAction, useInvalidate } from "@/lib/hooks";
import { qk, useClassroom, useCoTeachers } from "@/lib/queries";

export default function CoTeachersPage() {
  const { id } = useParams<{ id: string }>();
  const classroom = useClassroom(id);
  const teachers = useCoTeachers(id);
  const invalidate = useInvalidate();
  const { run } = useAction();
  const [adding, setAdding] = useState(false);

  async function remove(teacherId: string) {
    await run(() => removeCoTeacher(id, teacherId));
    void invalidate(qk.coTeachers(id));
  }

  return (
    <>
      <PageHeader title="Teachers" />
      <Page>
        <QueryView query={teachers}>
          {(list) => (
            <div className="space-y-3">
              {list.map((t) => {
                const isOwner = t.id === classroom.data?.teacher_id;
                return (
                  <Card key={t.id}>
                    <ListItem
                      leading={<User className="size-5 text-ink-muted" aria-hidden />}
                      title={t.name}
                      subtitle={isOwner ? "Owner" : undefined}
                      trailing={
                        !isOwner && (
                          <IconButton label={`Remove ${t.name}`} onClick={() => void remove(t.id)}>
                            <CircleMinus className="size-5" />
                          </IconButton>
                        )
                      }
                    />
                  </Card>
                );
              })}
            </div>
          )}
        </QueryView>
      </Page>
      <FabArea>
        <Fab icon={<UserPlus className="size-5" />} onClick={() => setAdding(true)}>
          Add co-teacher
        </Fab>
      </FabArea>
      {adding && <AddCoTeacherModal classroomId={id} onClose={() => setAdding(false)} />}
    </>
  );
}

function AddCoTeacherModal({ classroomId, onClose }: { classroomId: string; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const invalidate = useInvalidate();
  const toast = useToast();
  const { pending, run } = useAction();

  async function submit() {
    const added = await run(async () => {
      await addCoTeacher(classroomId, email.trim());
      return true;
    });
    if (!added) return;
    void invalidate(qk.coTeachers(classroomId));
    onClose();
    toast("Co-teacher added");
  }

  return (
    <FormModal title="Add co-teacher" onClose={onClose} onSubmit={submit} submitLabel="Add" submitting={pending}>
      <TextField
        label="Teacher email"
        type="email"
        required
        autoFocus
        hint="Must be an existing account registered as a teacher."
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
    </FormModal>
  );
}
