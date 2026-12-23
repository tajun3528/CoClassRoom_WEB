import { CenteredSpinner } from "@/components/ui";

/** Shown while a screen's route params resolve (they're request-time data). */
export default function Loading() {
  return <CenteredSpinner className="min-h-dvh items-center" />;
}
