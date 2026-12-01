import { useCallback, useEffect, useRef, useState } from "react";
import { newSession, type Session } from "./study";

const KEY = "eval-session-v1";

function load(): Session {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null") as Session | null;
    if (s && s.id && !s.completed) return s;
  } catch { /* ignore */ }
  return newSession();
}

export type SyncState = "idle" | "saving" | "saved" | "error";

export async function upload(s: Session) {
  const r = await fetch("/api/eval", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session: s }) });
  if (!r.ok) throw new Error(`Save failed (${r.status})`);
}

/** The participant's session: kept in this browser so they can leave and come back, and sent to the server on every page change. */
export function useSession() {
  const [s, setS] = useState<Session>(load);
  const [sync, setSync] = useState<SyncState>("idle");
  const latest = useRef(s);
  latest.current = s;

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }, [s]);

  const update = useCallback((fn: (s: Session) => Session) => setS((prev) => fn(prev)), []);

  const push = useCallback(async (next?: Session) => {
    const body = next ?? latest.current;
    if (!body.name.trim() || !body.role) return;
    setSync("saving");
    try { await upload(body); setSync("saved"); }
    catch { setSync("error"); }
  }, []);

  const restart = useCallback(() => {
    const n = newSession();
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    setS(n);
    setSync("idle");
  }, []);

  return { s, update, push, sync, restart };
}
