"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useToast } from "@/components/overlay";
import { errorMessage } from "./api/core";

/**
 * Runs a mutation with a pending flag; on failure shows the error as a
 * snackbar, like the Flutter screens' try/catch blocks. Resolves to the
 * result, or undefined when it failed.
 */
export function useAction() {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async <T>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
      setPending(true);
      try {
        const result = await fn();
        if (success) toast(success);
        return result;
      } catch (e) {
        toast(errorMessage(e));
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [toast],
  );

  return { pending, run };
}

/** Invalidates the given query keys, which refetches any screen showing them. */
export function useInvalidate() {
  const queryClient = useQueryClient();
  return useCallback(
    (...keys: QueryKey[]) => Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    [queryClient],
  );
}

/**
 * Opens a private file in a new tab. The tab opens synchronously, inside the
 * click, so popup blockers allow it; it is pointed at the signed URL once
 * that arrives.
 */
export function useOpenFile() {
  const toast = useToast();
  return useCallback(
    async (getUrl: () => Promise<string>) => {
      const tab = window.open("", "_blank");
      if (tab) tab.opener = null;
      try {
        const url = await getUrl();
        if (tab) tab.location.href = url;
        else window.location.assign(url);
      } catch (e) {
        tab?.close();
        toast(errorMessage(e));
      }
    },
    [toast],
  );
}
