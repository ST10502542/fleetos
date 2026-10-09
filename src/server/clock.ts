/** Only entry points (route handlers, server actions, server pages, scripts) call clock.now(). */
export const clock = { now: () => Date.now() };
