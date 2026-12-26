"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GraduationCap } from "lucide-react";
import { useState, type ReactNode } from "react";
import { freshness } from "@/lib/queries";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { AuthProvider } from "./auth";
import { ToastProvider } from "./overlay";

function MissingConfig() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <GraduationCap className="size-14 text-brand" aria-hidden />
      <h1 className="text-2xl">CoClassRoom</h1>
      <p className="max-w-md text-ink-muted">
        No Supabase project configured. Set <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in <code>.env.local</code>, then
        restart the dev server.
      </p>
    </main>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        // Like the Flutter app's autoDispose providers: show what's cached,
        // refetch whenever a screen mounts again. Slow-changing data stays
        // fresh for longer; see `freshness`.
        queries: { staleTime: 0, retry: 1 },
      },
    });
    for (const [queryKey, staleTime] of freshness) client.setQueryDefaults(queryKey, { staleTime });
    return client;
  });

  if (!isSupabaseConfigured) return <MissingConfig />;

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
