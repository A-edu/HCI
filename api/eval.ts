/**
 * Evaluation storage (Vercel Function + Upstash Redis from the Vercel Marketplace).
 *
 *   POST   /api/eval                  body: { session }  → saves/overwrites one session (no key needed)
 *   GET    /api/eval?key=…            → { sessions: [...] }   (results page)
 *   DELETE /api/eval?id=…&key=…       → removes one session    (results page)
 *
 * Env vars (set automatically when an Upstash Redis store is connected to the project):
 *   KV_REST_API_URL + KV_REST_API_TOKEN   (or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
 * Optional:
 *   RESULTS_KEY  passcode for reading/deleting results. If unset, results are readable by anyone with the URL.
 */
type Req = { method?: string; query: Record<string, string | string[] | undefined>; body?: unknown };
type Res = { status: (n: number) => Res; json: (b: unknown) => void; setHeader: (k: string, v: string) => void };

const HASH = "eval:sessions";
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd: (string | number)[]) {
  const r = await fetch(url!, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const j = (await r.json()) as { result?: unknown; error?: string };
  if (!r.ok || j.error) throw new Error(j.error || `Redis ${r.status}`);
  return j.result;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const keyOk = (q: Req["query"]) => !process.env.RESULTS_KEY || one(q.key) === process.env.RESULTS_KEY;

export default async function handler(req: Req, res: Res) {
  res.setHeader("Cache-Control", "no-store");
  if (!url || !token) return res.status(500).json({ error: "Storage is not connected. Add an Upstash Redis store to this Vercel project." });

  try {
    if (req.method === "POST") {
      const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as { session?: { id?: unknown } };
      const s = body?.session;
      if (!s || typeof s.id !== "string" || !/^[a-z0-9-]{6,40}$/i.test(s.id)) return res.status(400).json({ error: "Bad session" });
      const json = JSON.stringify({ ...s, savedAt: Date.now() });
      if (json.length > 200_000) return res.status(413).json({ error: "Too large" });
      await redis(["HSET", HASH, s.id, json]);
      return res.status(200).json({ ok: true });
    }

    if (!keyOk(req.query)) return res.status(401).json({ error: "Wrong passcode" });

    if (req.method === "GET") {
      const vals = ((await redis(["HVALS", HASH])) as string[] | null) ?? [];
      return res.status(200).json({ sessions: vals.map((v) => JSON.parse(v)) });
    }
    if (req.method === "DELETE") {
      await redis(["HDEL", HASH, one(req.query.id)]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    return res.status(500).json({ error: (e as Error).message });
  }
}
