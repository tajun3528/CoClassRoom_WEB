import { GraduationCap } from "lucide-react";
import { PublicOnly } from "@/components/auth";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <PublicOnly>
      <main className="flex min-h-dvh items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex flex-col items-center gap-2 text-center">
            <GraduationCap className="size-14 text-brand" aria-hidden />
            <p className="text-3xl font-normal text-ink">CoClassRoom</p>
          </div>
          {children}
        </div>
      </main>
    </PublicOnly>
  );
}
