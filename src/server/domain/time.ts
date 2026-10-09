export const TZ = "Africa/Johannesburg";
const SAST_OFFSET_MS = 2 * 3_600_000;

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" });
const dateYearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** "08:00" */
export const formatTime = (ms: number) => timeFmt.format(ms);
/** "9 Oct" */
export const formatDate = (ms: number) => dateFmt.format(ms);
/** "08:00" today (SAST), else "8 Oct 23:40" */
export const formatWhen = (ms: number, now: number) =>
  localDayKey(ms) === localDayKey(now) ? formatTime(ms) : `${formatDate(ms)} ${formatTime(ms)}`;
/** "9 Oct 2026, 08:00" */
export const formatDateTime = (ms: number) => `${dateYearFmt.format(ms)}, ${formatTime(ms)}`;
/** "2026-10-09" */
export const localDayKey = (ms: number) => dayKeyFmt.format(ms);

/** "YYYY-MM-DDTHH:mm" (datetime-local value) as SAST -> UTC ms. NaN when invalid. */
export const parseLocalDateTime = (s: string) => {
  // shortcut: SAST is fixed UTC+2 with no DST; switch to a tz library if TZ changes
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return NaN;
  const ms = Date.parse(s + ":00+02:00");
  // round-trip rejects impossible values the engine rolls over (02-31, T24:00)
  return Number.isNaN(ms) || toLocalInput(ms) !== s ? NaN : ms;
};

/** Inverse of parseLocalDateTime, for form defaults. */
export const toLocalInput = (ms: number) => new Date(ms + SAST_OFFSET_MS).toISOString().slice(0, 16);

export type TimelineItem<E> = E & { timeLabel: string; dateLabel: string | null };

/** Sorted by at then id; dateLabel set when the events span >1 local day and the day changes (or first event). */
export function timelineItems<E extends { id: number; at: number }>(events: E[]): TimelineItem<E>[] {
  const sorted = [...events].sort((a, b) => a.at - b.at || a.id - b.id);
  const spansDays = new Set(sorted.map((e) => localDayKey(e.at))).size > 1;
  return sorted.map((e, i) => ({
    ...e,
    timeLabel: formatTime(e.at),
    dateLabel: spansDays && (i === 0 || localDayKey(e.at) !== localDayKey(sorted[i - 1].at)) ? formatDate(e.at) : null,
  }));
}
