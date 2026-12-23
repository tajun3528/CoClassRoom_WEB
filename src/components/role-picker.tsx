"use client";

import { School, User } from "lucide-react";
import type { UserRole } from "@/lib/types";
import { Segmented } from "./ui";

export function RolePicker({ value, onChange }: { value: UserRole; onChange: (role: UserRole) => void }) {
  return (
    <Segmented
      label="I am a"
      value={value}
      onChange={onChange}
      options={[
        { value: "student", label: "Student", icon: <School className="size-4" aria-hidden /> },
        { value: "teacher", label: "Teacher", icon: <User className="size-4" aria-hidden /> },
      ]}
    />
  );
}
