"use client";

import { useSyncExternalStore } from "react";

// Tiny external store so the nav (in the layout) can show the dashboard poller's state.
export type LiveStatus = { paused: boolean; nowLabel: string | null };
let state: LiveStatus = { paused: false, nowLabel: null };
const subs = new Set<() => void>();

export function setLiveStatus(next: LiveStatus) {
  if (next.paused === state.paused && next.nowLabel === state.nowLabel) return;
  state = next;
  subs.forEach((f) => f());
}

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => void subs.delete(cb);
    },
    () => state,
    () => state,
  );
}
