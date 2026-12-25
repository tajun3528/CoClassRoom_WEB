"use client";

import { ChevronRight, ClipboardList, FileQuestion, TriangleAlert } from "lucide-react";
import type { DueClasswork } from "@/lib/types";
import { classColorFor, classworkRoute } from "@/lib/utils";
import { useSession } from "./auth";
import { Avatar, Card, ListItem } from "./ui";

/** One quiz or assignment on the Calendar or To-do list, opening where the role works on it. */
export function DueItemCard({
  item,
  subtitle,
  overdue = false,
}: {
  item: DueClasswork;
  subtitle: string;
  overdue?: boolean;
}) {
  const { isTeacher } = useSession();
  const Icon = item.isQuiz ? FileQuestion : ClipboardList;
  return (
    <Card>
      <ListItem
        href={classworkRoute(item, isTeacher)}
        leading={
          <Avatar color={classColorFor(item.classroomId)}>
            <Icon className="size-5" />
          </Avatar>
        }
        title={item.title}
        subtitle={subtitle}
        trailing={
          overdue ? (
            <TriangleAlert className="size-5 text-danger" aria-label="Overdue" />
          ) : (
            <ChevronRight className="size-5 text-ink-muted" aria-hidden />
          )
        }
      />
    </Card>
  );
}
