"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TIMEOUT_MS = 8000;

/** Polls `url` every `intervalMs` into client state. Keeps the last good data and flags `paused` on failure. `refetch` polls now. */
export function usePoll<T>(
  url: string,
  initial: T,
  intervalMs: number,
): { data: T; paused: boolean; refetch: () => void } {
  const [data, setData] = useState(initial);
  const [paused, setPaused] = useState(false);
  const run = useRef<() => void>(() => {});

  useEffect(() => {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let inFlight = false;
    let again = false;
    const poll = async () => {
      // A refetch during an in-flight poll queues one follow-up; the in-flight poll reschedules.
      if (inFlight) {
        again = true;
        return;
      }
      clearTimeout(timer);
      if (!document.hidden) {
        inFlight = true;
        try {
          const res = await fetch(url, { cache: "no-store", signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(TIMEOUT_MS)]) });
          if (!res.ok) throw new Error("bad status");
          setData((await res.json()) as T);
          setPaused(false);
        } catch {
          if (ctrl.signal.aborted) return;
          setPaused(true);
        } finally {
          inFlight = false;
        }
      }
      timer = setTimeout(poll, again ? 0 : intervalMs);
      again = false;
    };
    run.current = poll;
    timer = setTimeout(poll, intervalMs);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [url, intervalMs]);

  const refetch = useCallback(() => run.current(), []);
  return { data, paused, refetch };
}
