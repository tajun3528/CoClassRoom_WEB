"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/chrome";
import { DueItemCard } from "@/components/due-item";
import { Page, QueryView } from "@/components/ui";
import { listUpcomingDueItems } from "@/lib/api/dashboard";
import { qk } from "@/lib/queries";
import { fmtDateTime, isOverdue } from "@/lib/utils";

export default function CalendarPage() {
  const items = useQuery({ queryKey: qk.upcoming, queryFn: listUpcomingDueItems });

  return (
    <>
      <PageHeader title="Calendar" />
      <Page>
        <QueryView query={items}>
          {(list) =>
            list.length === 0 ? (
              <p className="py-28 text-center text-ink-muted">No upcoming due dates.</p>
            ) : (
              <div className="space-y-3">
                {list.map((item) => (
                  <DueItemCard
                    key={item.id}
                    item={item}
                    subtitle={`${item.classroomTitle} · due ${fmtDateTime(item.dueAt!)}`}
                    overdue={isOverdue(item.dueAt)}
                  />
                ))}
              </div>
            )
          }
        </QueryView>
      </Page>
    </>
  );
}
