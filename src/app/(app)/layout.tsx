import { RequireProfile } from "@/components/auth";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return <RequireProfile>{children}</RequireProfile>;
}
