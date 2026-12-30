"use client";

import { useQuery } from "@tanstack/react-query";
import { FileText, Trash2 } from "lucide-react";
import { useSession } from "@/components/auth";
import { Card, IconButton, ListItem, QueryView } from "@/components/ui";
import { deleteMaterial, getMaterialDownloadUrl, listMaterials } from "@/lib/api/classroom";
import { useAction, useInvalidate, useOpenFile } from "@/lib/hooks";
import { qk } from "@/lib/queries";
import { filenameOf, fmtDate } from "@/lib/utils";

export function MaterialsTab({ classroomId, canUpload }: { classroomId: string; canUpload: boolean }) {
  const { isTeacher } = useSession();
  const materials = useQuery({ queryKey: qk.materials(classroomId), queryFn: () => listMaterials(classroomId) });
  const openFile = useOpenFile();
  const invalidate = useInvalidate();
  const { run } = useAction();

  async function remove(id: string, fileKey: string) {
    await run(() => deleteMaterial(id, fileKey));
    void invalidate(qk.materials(classroomId));
  }

  return (
    <QueryView query={materials}>
      {(list) =>
        list.length === 0 ? (
          <p className="py-28 text-center text-ink-muted">
            {canUpload ? "No materials yet. Tap upload to add one." : "No materials yet."}
          </p>
        ) : (
          <div className="mx-auto max-w-3xl space-y-3 p-3 pb-28">
            {list.map((m) => (
              <Card key={m.id}>
                <ListItem
                  onClick={() => void openFile(() => getMaterialDownloadUrl(m.file_key))}
                  leading={<FileText className="size-6 text-ink-muted" aria-hidden />}
                  title={m.file_name ?? filenameOf(m.file_key)}
                  subtitle={fmtDate(m.created_at)}
                  trailing={
                    isTeacher && (
                      <IconButton label="Delete material" onClick={() => void remove(m.id, m.file_key)}>
                        <Trash2 className="size-5" />
                      </IconButton>
                    )
                  }
                />
              </Card>
            ))}
          </div>
        )
      }
    </QueryView>
  );
}
