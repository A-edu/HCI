import { useEffect, useMemo, useState, type ReactNode } from "react";
import "@fontsource-variable/schibsted-grotesk";
import { Download, RefreshCw, Trash2 } from "lucide-react";
import { useLtr } from "./Eval";
import { FLOWS, HEURISTICS, MEMBERS, SEVERITY, SITES, SUS, TASKS, susScore, type FlowId, type Session, type SiteId } from "./study";
import { Button, Segments, focus, inputCls } from "./ui";

const PASS = "eval-results-key";

type Who = "user" | "expert" | "all";

/* ───────────────────────── stats helpers ───────────────────────── */

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const median = (a: number[]) => {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y);
  const m = Math.floor(b.length / 2);
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
};
const sd = (a: number[]) => {
  const m = mean(a);
  if (m === null || a.length < 2) return null;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};
const f1 = (x: number | null, d = 1) => (x === null ? "–" : x.toFixed(d));
const secs = (ms: number | null) => {
  if (ms === null) return "–";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};
const when = (t?: number) => (t ? new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–");

function csv(rows: (string | number | boolean | null | undefined)[][]) {
  return rows.map((r) => r.map((v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}
function download(name: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────────────────────── page ───────────────────────── */

export default function Results() {
  useLtr("Results · SWE482 usability study");
  const [key, setKey] = useState(() => { try { return localStorage.getItem(PASS) || ""; } catch { return ""; } });
  const [draft, setDraft] = useState("");
  const [data, setData] = useState<Session[] | null>(null);
  const [state, setState] = useState<"loading" | "locked" | "error" | "ok">("loading");
  const [err, setErr] = useState("");
  const [who, setWho] = useState<Who>("user");
  const [incomplete, setIncomplete] = useState(false);

  const load = async (k = key) => {
    setState("loading");
    try {
      const r = await fetch(`/api/eval?key=${encodeURIComponent(k)}`);
      if (r.status === 401) { setState("locked"); return; }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      setData((j.sessions as Session[]).sort((a, b) => a.started - b.started));
      setState("ok");
      try { localStorage.setItem(PASS, k); } catch { /* ignore */ }
    } catch (e) { setErr((e as Error).message); setState("error"); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line

  const remove = async (s: Session) => {
    if (!confirm(`Delete ${s.name || "this response"}'s answers? This can't be undone.`)) return;
    await fetch(`/api/eval?id=${encodeURIComponent(s.id)}&key=${encodeURIComponent(key)}`, { method: "DELETE" });
    load();
  };

  const all = data ?? [];
  const rows = useMemo(() => all.filter((s) => s.role && (incomplete || s.completed) && (who === "all" || s.role === who)), [all, who, incomplete]);
  const experts = useMemo(() => all.filter((s) => s.role === "expert"), [all]);

  return (
    <div dir="ltr" className="min-h-screen bg-ev-paper font-ev text-ev-ink antialiased [font-variant-numeric:proportional-nums]">
      <div className="mx-auto max-w-[1180px] px-6 py-12 md:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[15px] font-semibold text-ev-muted">SWE482 usability study</div>
            <h1 className="mt-1 text-[36px] font-bold tracking-[-0.02em]">Results</h1>
          </div>
          {state === "ok" && (
            <div className="flex gap-2">
              <Button kind="line" onClick={() => load()}><span className="inline-flex items-center gap-2"><RefreshCw size={16} /> Refresh</span></Button>
              <Button kind="line" onClick={() => download("eval-raw.json", JSON.stringify(all, null, 2), "application/json")}><span className="inline-flex items-center gap-2"><Download size={16} /> All data (JSON)</span></Button>
            </div>
          )}
        </div>

        {state === "loading" && <p className="mt-16 text-ev-muted">Loading responses…</p>}
        {state === "error" && <p className="mt-16 text-ev-bad">Couldn't load results: {err}</p>}
        {state === "locked" && (
          <form className="mt-16 max-w-sm" onSubmit={(e) => { e.preventDefault(); setKey(draft); load(draft); }}>
            <label className="block text-[15px] font-semibold">Passcode</label>
            <p className="text-[14px] text-ev-muted">Results are only for the project group.</p>
            <div className="mt-3 flex gap-2">
              <input type="password" autoFocus className={`${inputCls} h-11`} value={draft} onChange={(e) => setDraft(e.target.value)} />
              <Button type="submit">Open</Button>
            </div>
          </form>
        )}

        {state === "ok" && (
          <>
            <Summary all={all} />

            <div className="sticky top-0 z-10 -mx-2 mt-10 flex flex-wrap items-center gap-4 bg-ev-paper/95 px-2 py-3 backdrop-blur">
              <Segments<Who> name="Respondents" value={who} onChange={setWho} options={[{ v: "user", label: "Participants" }, { v: "expert", label: "Group members" }, { v: "all", label: "Everyone" }]} />
              <label className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" checked={incomplete} onChange={(e) => setIncomplete(e.target.checked)} className="h-4 w-4 accent-[#2343D6]" />
                Include unfinished responses
              </label>
              <span className="text-[14px] text-ev-muted">{rows.length} response{rows.length === 1 ? "" : "s"} in the figures below</span>
            </div>

            <TaskTable rows={rows} />
            <SusBlock rows={rows} />
            <ExpertBlock experts={experts.filter((s) => incomplete || s.completed)} />
            <Comments rows={rows} />
            <Responses all={all} onDelete={remove} />
          </>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── blocks ───────────────────────── */

function Block({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-[-0.01em]">{title}</h2>
          {sub && <p className="mt-1 max-w-[72ch] text-[15px] text-ev-muted">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const CsvBtn = ({ onClick }: { onClick: () => void }) => (
  <button onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[14px] font-semibold text-ev-cobalt hover:bg-ev-cobaltsoft ${focus}`}><Download size={15} /> CSV</button>
);

const th = "px-4 py-3 text-left text-[13px] font-semibold text-ev-muted";
const td = "px-4 py-3 align-top text-[15px]";
const tableWrap = "overflow-x-auto rounded-xl border border-ev-rule bg-ev-card";

/** Single-hue horizontal bar with the value in text beside it (never colour alone). */
function Bar({ value, max, label, title }: { value: number | null; max: number; label: string; title?: string }) {
  return (
    <div className="flex items-center gap-3" title={title}>
      <div className="h-2.5 w-[140px] shrink-0 rounded-full bg-ev-wash">
        {value !== null && <div className="h-2.5 rounded-full bg-ev-cobalt" style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />}
      </div>
      <span>{label}</span>
    </div>
  );
}

function Summary({ all }: { all: Session[] }) {
  const n = (role: string, done: boolean) => all.filter((s) => s.role === role && !!s.completed === done).length;
  const tiles = [
    ["Participants finished", n("user", true)],
    ["Participants in progress", n("user", false)],
    ["Group members finished", n("expert", true)],
    ["Group members in progress", n("expert", false)],
  ] as const;
  return (
    <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-ev-rule bg-ev-rule md:grid-cols-4">
      {tiles.map(([l, v]) => (
        <div key={l} className="bg-ev-card px-5 py-4">
          <div className="text-[32px] font-bold leading-none">{v}</div>
          <div className="mt-2 text-[14px] text-ev-muted">{l}</div>
        </div>
      ))}
    </div>
  );
}

function TaskTable({ rows }: { rows: Session[] }) {
  const stats = TASKS.map((t, i) => {
    const recs = rows.map((s) => s.tasks[t.id]).filter((r) => r && r.finishedAt);
    const ok = recs.filter((r) => r!.success).length;
    const times = recs.filter((r) => r!.success && r!.timeMs !== undefined).map((r) => r!.timeMs!);
    const seqs = recs.map((r) => r!.seq).filter((x): x is number => !!x);
    return { t, n: i + 1, attempts: recs.length, ok, rate: recs.length ? ok / recs.length : null, med: median(times), seq: mean(seqs), seqSd: sd(seqs) };
  });
  const exportCsv = () => download("tasks.csv", csv([
    ["name", "role", "task", "title", "success", "time_s", "seq", "opens", "comment", "detail"],
    ...rows.flatMap((s) => TASKS.map((t) => {
      const r = s.tasks[t.id];
      return [s.name, s.role, t.id, t.title, r?.finishedAt ? r.success : "", r?.timeMs !== undefined ? Math.round(r.timeMs / 1000) : "", r?.seq ?? "", r?.opens ?? "", r?.comment ?? "", r?.detail ? JSON.stringify(r.detail) : ""];
    })),
  ]));
  return (
    <Block title="Tasks" sub="Success is detected from what people actually did in the prototype. Time is from first opening the prototype to the last action in it, for successful attempts only. Ease is the Single Ease Question, 1 (very difficult) to 7 (very easy)." action={<CsvBtn onClick={exportCsv} />}>
      <div className={tableWrap}>
        <table className="w-full min-w-[820px]">
          <thead className="border-b border-ev-rule"><tr><th className={th}>Task</th><th className={th}>Completed</th><th className={th}>Median time</th><th className={th}>Ease (mean, SD)</th></tr></thead>
          <tbody className="divide-y divide-ev-rule">
            {stats.map((x) => (
              <tr key={x.t.id}>
                <td className={td}><div className="font-semibold">{x.n}. {x.t.title}</div><div className="text-[13px] text-ev-muted">{SITES[FLOWS[x.t.flow].site].name}, {FLOWS[x.t.flow].name.toLowerCase()}</div></td>
                <td className={td}><Bar value={x.rate} max={1} label={x.attempts ? `${x.ok} of ${x.attempts} (${Math.round(x.rate! * 100)}%)` : "No attempts yet"} /></td>
                <td className={`${td}`}>{secs(x.med)}</td>
                <td className={td}><Bar value={x.seq} max={7} label={x.seq === null ? "–" : `${f1(x.seq)}${x.seqSd !== null ? ` (${f1(x.seqSd)})` : ""}`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Block>
  );
}

function SusBlock({ rows }: { rows: Session[] }) {
  const sites = (Object.keys(SITES) as SiteId[]).map((site) => {
    const scores = rows.map((s) => ({ s, v: susScore(s.sus[site]) })).filter((x): x is { s: Session; v: number } => x.v !== null);
    const vs = scores.map((x) => x.v);
    return { site, scores, m: mean(vs), sd: sd(vs) };
  });
  const exportCsv = () => download("sus.csv", csv([
    ["name", "role", "site", ...SUS.map((_, i) => `q${i + 1}`), "score"],
    ...rows.flatMap((s) => (Object.keys(SITES) as SiteId[]).filter((site) => s.sus[site]).map((site) => [s.name, s.role, site, ...(s.sus[site] ?? []), susScore(s.sus[site])])),
  ]));
  return (
    <Block title="System Usability Scale" sub="Scored 0–100 (Brooke, 1996). 68 is the commonly cited average across studies (Sauro, 2011): above it is better than average." action={<CsvBtn onClick={exportCsv} />}>
      <div className="grid gap-4 md:grid-cols-2">
        {sites.map((x) => (
          <div key={x.site} className="rounded-xl border border-ev-rule bg-ev-card p-6">
            <div className="text-[15px] font-semibold">{SITES[x.site].name}</div>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-[44px] font-bold leading-none">{f1(x.m)}</span>
              <span className="text-[14px] text-ev-muted">mean{x.sd !== null ? `, SD ${f1(x.sd)}` : ""}, n = {x.scores.length}</span>
            </div>
            {/* strip of individual scores on a 0–100 axis, with the 68 reference */}
            <div className="relative mt-8 h-10">
              <div className="absolute inset-x-0 top-4 h-px bg-ev-rule" />
              <div className="absolute top-0 h-9 border-l border-dashed border-ev-faint" style={{ left: "68%" }}>
                <span className="absolute -top-5 -translate-x-1/2 text-[12px] text-ev-muted">68</span>
              </div>
              {x.scores.map(({ s, v }) => (
                <span key={s.id} title={`${s.name}: ${v}`} className="absolute top-[10px] h-3 w-3 -translate-x-1/2 rounded-full border-2 border-ev-card bg-ev-cobalt" style={{ left: `${v}%` }} />
              ))}
              <div className="absolute inset-x-0 top-7 flex justify-between text-[12px] text-ev-faint"><span>0</span><span>100</span></div>
            </div>
          </div>
        ))}
      </div>
    </Block>
  );
}

const STATUS = { fixed: ["Fixed", "text-ev-ok"], partly: ["Partly", "text-ev-warn"], not: ["Not fixed", "text-ev-bad"] } as const;

function ExpertBlock({ experts }: { experts: Session[] }) {
  const flows = Object.keys(FLOWS) as FlowId[];
  const reviewers = (f: FlowId) => experts.filter((e) => e.reviews[f]);
  const issues = experts.flatMap((e) => flows.flatMap((f) => (e.reviews[f]?.issues ?? []).filter((i) => i.text.trim()).map((i) => ({ ...i, flow: f, by: e.name }))))
    .sort((a, b) => (b.severity ?? -1) - (a.severity ?? -1));

  const exportFlaws = () => download("expert-flaws.csv", csv([
    ["evaluator", "flow", "flaw", "kind", "status", "note"],
    ...experts.flatMap((e) => flows.flatMap((f) => FLOWS[f].flaws.filter(() => e.reviews[f]).map((fl) => [e.name, f, fl.text, fl.kind, e.reviews[f]!.flaws[fl.id]?.status ?? "", e.reviews[f]!.flaws[fl.id]?.note ?? ""]))),
  ]));
  const exportHeur = () => download("expert-heuristics.csv", csv([
    ["evaluator", "flow", ...HEURISTICS.map((h) => h.name)],
    ...experts.flatMap((e) => flows.filter((f) => e.reviews[f]).map((f) => [e.name, f, ...e.reviews[f]!.heuristics])),
  ]));
  const exportIssues = () => download("expert-issues.csv", csv([
    ["evaluator", "flow", "where", "problem", "heuristic", "severity", "suggested_fix"],
    ...issues.map((i) => [i.by, i.flow, i.screen, i.text, i.heuristic !== null ? HEURISTICS[i.heuristic].name : "", i.severity, i.fix]),
  ]));

  return (
    <>
      <Block title="Expert review: original problems" sub="Each group member's verdict on whether the problems found on the live websites are fixed in the prototype." action={<CsvBtn onClick={exportFlaws} />}>
        <div className="space-y-4">
          {flows.map((f) => {
            const rs = reviewers(f);
            return (
              <div key={f} className={tableWrap}>
                <table className="w-full min-w-[760px]">
                  <thead className="border-b border-ev-rule">
                    <tr>
                      <th className={`${th} text-[15px] text-ev-ink`}>{FLOWS[f].name} <span className="font-normal text-ev-muted">({MEMBERS.find((m) => m.id === FLOWS[f].owner)!.name})</span></th>
                      {rs.length ? rs.map((e) => <th key={e.id} className={`${th} w-[130px]`}>{e.name}</th>) : <th className={th}>No reviews yet</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ev-rule">
                    {FLOWS[f].flaws.map((fl) => (
                      <tr key={fl.id}>
                        <td className={`${td} text-[14px]`}><span className="mr-2 text-[12px] font-semibold text-ev-muted">{fl.kind === "minor" ? "Minor" : "Major"}</span>{fl.text}</td>
                        {rs.map((e) => {
                          const v = e.reviews[f]!.flaws[fl.id];
                          const st = v?.status ? STATUS[v.status] : null;
                          return <td key={e.id} className={`${td} text-[14px] font-semibold ${st ? st[1] : "text-ev-faint"}`} title={v?.note || undefined}>{st ? st[0] : "–"}{v?.note ? " *" : ""}</td>;
                        })}
                        {!rs.length && <td />}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
          <p className="text-[13px] text-ev-muted">* has a note; hover to read it.</p>
        </div>
      </Block>

      <Block title="Expert review: heuristics" sub="Mean rating per flow, from 1 (clearly breaks the heuristic) to 5 (fully follows it). Darker means a higher rating." action={<CsvBtn onClick={exportHeur} />}>
        <div className={tableWrap}>
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-ev-rule"><tr><th className={th}>Heuristic</th>{flows.map((f) => <th key={f} className={`${th} w-[150px]`}>{FLOWS[f].name}<div className="font-normal">n = {reviewers(f).length}</div></th>)}</tr></thead>
            <tbody className="divide-y divide-ev-rule">
              {HEURISTICS.map((h, i) => (
                <tr key={h.name}>
                  <td className={`${td} text-[14px]`}>{i + 1}. {h.name}</td>
                  {flows.map((f) => {
                    const v = mean(reviewers(f).map((e) => e.reviews[f]!.heuristics[i]).filter((x): x is number => !!x));
                    // sequential single hue: cobalt at an opacity proportional to the rating
                    const a = v === null ? 0 : 0.12 + ((v - 1) / 4) * 0.88;
                    return (
                      <td key={f} className="p-1">
                        <div className="flex h-10 items-center justify-center rounded-md text-[15px] font-semibold" style={{ background: `rgba(35,67,214,${a})`, color: a > 0.55 ? "#fff" : "#18212B" }} title={v === null ? "No ratings" : `${h.name}: ${v.toFixed(2)}`}>
                          {f1(v)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      <Block title="Expert review: new problems" sub="Problems the group found in the prototype, most severe first. Severity follows Nielsen's 0–4 scale." action={<CsvBtn onClick={exportIssues} />}>
        {issues.length === 0 ? <p className="text-ev-muted">No problems reported yet.</p> : (
          <div className={tableWrap}>
            <table className="w-full min-w-[900px]">
              <thead className="border-b border-ev-rule"><tr><th className={th}>Severity</th><th className={th}>Flow and place</th><th className={th}>Problem</th><th className={th}>Heuristic</th><th className={th}>Suggested fix</th><th className={th}>By</th></tr></thead>
              <tbody className="divide-y divide-ev-rule">
                {issues.map((i) => (
                  <tr key={i.id + i.by}>
                    <td className={`${td} whitespace-nowrap font-semibold`}>{i.severity ?? "–"} <span className="font-normal text-ev-muted">{i.severity !== null ? SEVERITY[i.severity].label : ""}</span></td>
                    <td className={`${td} text-[14px]`}><div className="font-semibold">{FLOWS[i.flow].name}</div><div className="text-ev-muted">{i.screen}</div></td>
                    <td className={`${td} text-[14px]`}>{i.text}</td>
                    <td className={`${td} text-[14px]`}>{i.heuristic !== null ? HEURISTICS[i.heuristic].name : "–"}</td>
                    <td className={`${td} text-[14px]`}>{i.fix || "–"}</td>
                    <td className={`${td} text-[14px]`}>{i.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>
    </>
  );
}

function Comments({ rows }: { rows: Session[] }) {
  const taskC = TASKS.map((t, i) => ({ t, n: i + 1, list: rows.map((s) => ({ s, c: s.tasks[t.id]?.comment?.trim() })).filter((x) => x.c) }));
  const fin: [keyof Session["final"], string][] = [["useful", "Most useful"], ["confusing", "Most confusing"], ["change", "One thing to change"]];
  const exportCsv = () => download("comments.csv", csv([
    ["name", "role", "where", "comment"],
    ...rows.flatMap((s) => [
      ...TASKS.filter((t) => s.tasks[t.id]?.comment?.trim()).map((t) => [s.name, s.role, `task ${t.id}`, s.tasks[t.id]!.comment]),
      ...fin.filter(([k]) => s.final[k]?.trim()).map(([k, l]) => [s.name, s.role, l, s.final[k]]),
    ]),
  ]));
  return (
    <Block title="Comments" action={<CsvBtn onClick={exportCsv} />}>
      <div className="grid gap-4 md:grid-cols-2">
        {[...taskC.map((x) => ({ title: `Task ${x.n}. ${x.t.title}`, list: x.list.map((y) => ({ who: y.s.name, c: y.c! })) })),
          ...fin.map(([k, l]) => ({ title: l, list: rows.filter((s) => s.final[k]?.trim()).map((s) => ({ who: s.name, c: s.final[k]! })) }))]
          .map((g) => (
            <div key={g.title} className="rounded-xl border border-ev-rule bg-ev-card p-5">
              <div className="text-[15px] font-semibold">{g.title}</div>
              {g.list.length === 0 ? <p className="mt-2 text-[14px] text-ev-faint">No comments</p> : (
                <ul className="mt-3 space-y-3">
                  {g.list.map((x, i) => <li key={i} className="text-[14px] leading-relaxed">“{x.c}” <span className="text-ev-muted">({x.who})</span></li>)}
                </ul>
              )}
            </div>
          ))}
      </div>
    </Block>
  );
}

function Responses({ all, onDelete }: { all: Session[]; onDelete: (s: Session) => void }) {
  return (
    <Block title="Responses" sub="Every response received, including unfinished ones. Delete test runs before writing up.">
      <div className={tableWrap}>
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-ev-rule"><tr><th className={th}>Name</th><th className={th}>Role</th><th className={th}>Started</th><th className={th}>Status</th><th className={th}>Tasks done</th><th className={th} /></tr></thead>
          <tbody className="divide-y divide-ev-rule">
            {all.map((s) => (
              <tr key={s.id}>
                <td className={`${td} font-semibold`}>{s.name || "–"}</td>
                <td className={td}>{s.role === "expert" ? "Group member" : s.role === "user" ? "Participant" : "–"}</td>
                <td className={`${td}`}>{when(s.started)}</td>
                <td className={td}>{s.completed ? <span className="text-ev-ok">Finished {when(s.completed)}</span> : <span className="text-ev-muted">On “{s.page}”</span>}</td>
                <td className={`${td}`}>{Object.values(s.tasks).filter((t) => t?.finishedAt).length} of {TASKS.length}</td>
                <td className={`${td} text-right`}>
                  <button onClick={() => onDelete(s)} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[14px] text-ev-muted hover:text-ev-bad ${focus}`}><Trash2 size={15} /> Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Block>
  );
}
