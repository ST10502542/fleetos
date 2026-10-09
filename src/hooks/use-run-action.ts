"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionError, ActionResult } from "@/server/action";

/** Runs a server action and toasts the outcome. No router.refresh: callers refetch their polled data in onOk/onError. */
export function useRunAction() {
  const [pending, start] = useTransition();
  function run<T>(
    call: () => Promise<ActionResult<T>>,
    o: { success?: string; onOk?: (data: T) => void; onError?: (e: ActionError) => boolean | void } = {},
  ) {
    start(async () => {
      let r: ActionResult<T>;
      try {
        r = await call();
      } catch {
        // Network/server failure: toast instead of hitting the error boundary, and let callers refetch.
        toast.error("Couldn't reach the server, try again.");
        o.onError?.({ code: "INTERNAL", message: "Couldn't reach the server, try again." });
        return;
      }
      if (!r.ok) {
        // onError returning true means the caller shows the error itself (no toast)
        if (!o.onError?.(r.error)) toast.error(r.error.message);
        return;
      }
      if (o.success) toast.success(o.success);
      o.onOk?.(r.data);
    });
  }
  return { pending, run };
}

export type RunAction = ReturnType<typeof useRunAction>["run"];
