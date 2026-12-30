import { RequireProfile } from "@/components/auth";
import { PushSync } from "@/components/push";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <RequireProfile>
      <PushSync />
      {children}
    </RequireProfile>
  );
}
