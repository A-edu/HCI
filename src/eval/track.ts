/**
 * Silent event log used by the evaluation form (/eval) to tell whether a task was done.
 * The prototype writes here; the form (same origin, another tab) reads it. Nothing is shown to the user.
 */
export type EvalEvent = { t: number; type: string; [k: string]: unknown };

const KEY = "eval-events-v1";
const MAX = 500;

export function track(type: string, data: Record<string, unknown> = {}) {
  try {
    const list: EvalEvent[] = JSON.parse(localStorage.getItem(KEY) || "[]");
    list.push({ ...data, t: Date.now(), type });
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* storage unavailable: evaluation just won't detect success */
  }
}

export function readEvents(since = 0): EvalEvent[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) || "[]") as EvalEvent[]).filter((e) => e.t >= since);
  } catch {
    return [];
  }
}
