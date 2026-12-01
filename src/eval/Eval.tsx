import { useEffect, useMemo, useState, type ReactNode } from "react";
import "@fontsource-variable/schibsted-grotesk";
import { Check, ExternalLink, Plus, Trash2, RotateCcw } from "lucide-react";
import { setFavicon } from "../favicon";
import { readEvents } from "./track";
import { useSession, type SyncState } from "./store";
import {
  FLOWS, MEMBERS, TASKS, SITES, START, SUS, HEURISTICS, SEVERITY, SEQ_Q, emptyReview, pages,
  type FlowId, type Page, type Session, type SiteId, type Task, type Review, type Issue, type FlawStatus,
} from "./study";
import { Button, Field, Scale, Segments, inputCls, focus, SITE_THEME } from "./ui";

/** Use a document-level LTR/English context while the form is open (the prototypes are RTL). */
export function useLtr(title: string) {
  useEffect(() => {
    const h = document.documentElement;
    const prev = { dir: h.dir, lang: h.lang };
    h.dir = "ltr"; h.lang = "en"; document.title = title; setFavicon("/favicons/hub.svg");
    return () => { h.dir = prev.dir; h.lang = prev.lang; };
  }, [title]);
}

export default function Eval() {
  useLtr("Usability study · SWE482");
  const { s, update, push, sync, restart } = useSession();
  const seq = useMemo(() => pages(s), [s.role, s.reviewFlows.join()]); // eslint-disable-line
  const idx = Math.max(0, seq.findIndex((p) => p.id === s.page));
  const page = seq[idx];
  const [visited, setVisited] = useState<Set<string>>(() => new Set(seq.slice(0, idx + 1).map((p) => p.id)));

  const go = (to: number) => {
    const target = seq[Math.min(Math.max(to, 0), seq.length - 1)];
    setVisited((v) => new Set(v).add(target.id));
    update((x) => ({ ...x, page: target.id }));
    window.scrollTo({ top: 0 });
  };

  /** Leave the current page forwards: finish what's needed on it, then save to the server. */
  const next = () => {
    let n = page.kind === "task" ? finishTask(s, page.task) : s;
    const to = seq[Math.min(idx + 1, seq.length - 1)];
    n = { ...n, page: to.id, completed: to.kind === "done" ? Date.now() : n.completed };
    update(() => n);
    setVisited((v) => new Set(v).add(to.id));
    window.scrollTo({ top: 0 });
    push(n);
  };

  const canGoBack = idx > 0 && page.kind !== "done";

  return (
    <div dir="ltr" className="min-h-screen bg-ev-paper font-ev text-ev-ink antialiased [font-variant-numeric:proportional-nums]">
      <div className="mx-auto flex max-w-[1180px]">
        <Rail seq={seq} idx={idx} visited={visited} onJump={(i) => go(i)} sync={sync} onRetry={() => push()} done={page.kind === "done"} />
        <main className="min-w-0 flex-1 px-6 pb-40 pt-10 md:px-14 md:pt-16">
          <MobileProgress seq={seq} idx={idx} />
          <div className="max-w-[680px]">
            <PageBody page={page} s={s} update={update} restart={restart} />
          </div>
        </main>
      </div>
      {page.kind !== "done" && (
        <Footer
          back={canGoBack ? () => go(idx - 1) : undefined}
          next={next}
          ready={ready(page, s)}
          label={page.kind === "final" ? "Send my answers" : page.kind === "welcome" ? "Start" : "Continue"}
        />
      )}
    </div>
  );
}

/* ───────────────────────── task timing & scoring ───────────────────────── */

function finishTask(s: Session, t: Task): Session {
  const rec = s.tasks[t.id];
  if (!rec?.firstOpen) return s;
  const ev = readEvents(rec.firstOpen);
  const lastActivity = ev.length ? ev[ev.length - 1].t : undefined;
  const end = lastActivity ?? Date.now();
  const out = t.evaluate(rec.firstOpen, rec.prep ?? {});
  return {
    ...s,
    tasks: { ...s.tasks, [t.id]: { ...rec, lastActivity, finishedAt: Date.now(), timeMs: Math.max(0, end - rec.firstOpen), success: out.success, detail: out.detail } },
  };
}

function ready(p: Page, s: Session): { ok: boolean; why?: string } {
  switch (p.kind) {
    case "welcome":
      if (!s.role) return { ok: false, why: "Choose who you are" };
      if (s.role === "user" && s.name.trim().length < 2) return { ok: false, why: "Enter your name" };
      if (s.role === "expert" && !s.member) return { ok: false, why: "Choose your name" };
      if (s.role === "expert" && !s.reviewFlows.length) return { ok: false, why: "Choose at least one flow to review" };
      return { ok: true };
    case "task": {
      const r = s.tasks[p.task.id];
      if (!r?.firstOpen) return { ok: false, why: "Open the prototype first" };
      if (!r.seq) return { ok: false, why: "Rate how easy it was" };
      return { ok: true };
    }
    case "sus": {
      const left = (s.sus[p.site] ?? []).filter(Boolean).length;
      return left === 10 ? { ok: true } : { ok: false, why: `${10 - left} statement${10 - left === 1 ? "" : "s"} left` };
    }
    case "review": {
      const r = s.reviews[p.flow] ?? emptyReview();
      const flawsLeft = FLOWS[p.flow].flaws.filter((f) => !r.flaws[f.id]?.status).length;
      const hLeft = r.heuristics.filter((h) => !h).length;
      if (flawsLeft) return { ok: false, why: `Check ${flawsLeft} more original problem${flawsLeft === 1 ? "" : "s"}` };
      if (hLeft) return { ok: false, why: `Rate ${hLeft} more heuristic${hLeft === 1 ? "" : "s"}` };
      const half = r.issues.find((i) => !i.text.trim() || i.heuristic === null || i.severity === null);
      if (half) return { ok: false, why: "Finish or remove the incomplete problem" };
      return { ok: true };
    }
    default:
      return { ok: true };
  }
}

/* ───────────────────────── chrome ───────────────────────── */

function stepLabel(p: Page) {
  switch (p.kind) {
    case "welcome": return "Welcome";
    case "intro": return "How it works";
    case "task": return `Task ${p.n}. ${p.task.title}`;
    case "sus": return `Your view of ${SITES[p.site].name}`;
    case "review": return `Review: ${FLOWS[p.flow].name}`;
    case "final": return "Final thoughts";
    case "done": return "Done";
  }
}

function Rail({ seq, idx, visited, onJump, sync, onRetry, done }: {
  seq: Page[]; idx: number; visited: Set<string>; onJump: (i: number) => void; sync: SyncState; onRetry: () => void; done: boolean;
}) {
  const parts = seq.reduce<{ part: string; items: { p: Page; i: number }[] }[]>((acc, p, i) => {
    if (p.kind === "done") return acc;
    const last = acc[acc.length - 1];
    if (last && last.part === p.part) last.items.push({ p, i });
    else acc.push({ part: p.part, items: [{ p, i }] });
    return acc;
  }, []);
  return (
    <aside className="sticky top-0 hidden h-screen w-[280px] shrink-0 flex-col border-r border-ev-rule px-8 pt-16 pb-28 lg:flex">
      <div className="text-[15px] font-bold leading-tight">SWE482 usability study</div>
      <div className="mt-1 text-[13px] text-ev-muted">Saudi Post and Haraj redesigns</div>
      <nav className="mt-8 flex-1 space-y-5 overflow-y-auto pr-1" aria-label="Progress">
        {parts.map((g) => (
          <div key={g.part}>
            <div className="mb-2 text-[13px] font-semibold text-ev-muted">{g.part}</div>
            <ol className="space-y-0.5">
              {g.items.map(({ p, i }) => {
                const cur = i === idx;
                const past = i < idx || done;
                const can = !done && visited.has(p.id) && !cur;
                return (
                  <li key={p.id}>
                    <button disabled={!can} onClick={() => onJump(i)}
                      className={`group flex w-full items-start gap-2.5 rounded-md py-1 pl-2 pr-1 text-left text-[14px] leading-snug ${focus} ${cur ? "bg-ev-card font-semibold shadow-[inset_3px_0_0_#2343D6]" : past ? "text-ev-ink" : "text-ev-faint"} ${can ? "hover:bg-ev-wash" : ""}`}>
                      <span className={`mt-[3px] flex h-[14px] w-[14px] shrink-0 items-center justify-center rounded-full border ${past ? "border-ev-ink bg-ev-ink text-white" : cur ? "border-ev-cobalt" : "border-ev-rule"}`}>
                        {past && <Check size={9} strokeWidth={3.5} />}
                      </span>
                      {stepLabel(p)}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </nav>
      <SyncNote sync={sync} onRetry={onRetry} />
    </aside>
  );
}

function SyncNote({ sync, onRetry }: { sync: SyncState; onRetry: () => void }) {
  if (sync === "error")
    return (
      <div className="text-[13px] text-ev-bad">
        Couldn't save to the server. Your answers are still kept in this browser.{" "}
        <button onClick={onRetry} className={`font-semibold underline ${focus}`}>Try again</button>
      </div>
    );
  return <div className="text-[13px] text-ev-muted">{sync === "saving" ? "Saving…" : sync === "saved" ? "Answers saved" : "Answers save as you go"}</div>;
}

function MobileProgress({ seq, idx }: { seq: Page[]; idx: number }) {
  const total = seq.length - 1;
  return (
    <div className="mb-8 lg:hidden">
      <div className="text-[13px] text-ev-muted">Step {Math.min(idx + 1, total)} of {total}</div>
      <div className="mt-2 h-1 rounded-full bg-ev-rule"><div className="h-1 rounded-full bg-ev-cobalt" style={{ width: `${(Math.min(idx + 1, total) / total) * 100}%` }} /></div>
    </div>
  );
}

function Footer({ back, next, ready, label }: { back?: () => void; next: () => void; ready: { ok: boolean; why?: string }; label: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ev-rule bg-ev-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1180px]">
        <div className="hidden w-[280px] shrink-0 lg:block" />
        <div className="flex flex-1 items-center px-6 py-4 md:px-14">
          <div className="flex w-full max-w-[680px] items-center gap-4">
            {back ? <Button kind="quiet" onClick={back} className="-ml-5">Back</Button> : <span />}
            <span className="ml-auto text-[14px] text-ev-muted" aria-live="polite">{ready.ok ? "" : ready.why}</span>
            <Button onClick={next} disabled={!ready.ok} className="min-w-[150px]">{label}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── pages ───────────────────────── */

type Upd = (fn: (s: Session) => Session) => void;

function PageBody({ page, s, update, restart }: { page: Page; s: Session; update: Upd; restart: () => void }) {
  switch (page.kind) {
    case "welcome": return <Welcome s={s} update={update} />;
    case "intro": return <Intro />;
    case "task": return <TaskPage task={page.task} n={page.n} s={s} update={update} />;
    case "sus": return <SusPage site={page.site} s={s} update={update} />;
    case "review": return <ReviewPage flow={page.flow} s={s} update={update} />;
    case "final": return <Final s={s} update={update} />;
    case "done": return <Done s={s} restart={restart} />;
  }
}

function H1({ children }: { children: ReactNode }) {
  return <h1 className="text-[34px] font-bold leading-[1.12] tracking-[-0.02em] md:text-[40px]">{children}</h1>;
}
function Lead({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-[18px] leading-[1.55] text-ev-muted">{children}</p>;
}
function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-[20px] font-bold tracking-[-0.01em]">{title}</h2>
      {sub && <p className="mt-1 text-[15px] leading-relaxed text-ev-muted">{sub}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Welcome({ s, update }: { s: Session; update: Upd }) {
  const setRole = (role: Session["role"]) => update((x) => ({ ...x, role, ...(role === "user" ? { member: undefined, reviewFlows: [], name: x.member ? "" : x.name } : {}) }));
  const pickMember = (id: (typeof MEMBERS)[number]["id"]) => {
    const m = MEMBERS.find((x) => x.id === id)!;
    update((x) => ({ ...x, member: id, name: m.name, reviewFlows: (Object.keys(FLOWS) as FlowId[]).filter((f) => f !== m.flow) }));
  };
  const toggleFlow = (f: FlowId) => update((x) => ({ ...x, reviewFlows: x.reviewFlows.includes(f) ? x.reviewFlows.filter((y) => y !== f) : [...x.reviewFlows, f] }));

  return (
    <>
      <H1>Try our redesigns of Saudi Post and Haraj, then tell us how it went.</H1>
      <Lead>
        You'll do six short tasks on our prototypes and answer a few questions. It takes about 20 minutes.
        We're testing the designs, not you, so there are no wrong answers.
      </Lead>

      <Section title="Who are you?">
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ["user", "I'm taking part", "A student from another group"],
            ["expert", "I'm in the project group", "Also review flows against Nielsen's heuristics"],
          ] as const).map(([v, t, d]) => {
            const on = s.role === v;
            return (
              <button key={v} type="button" onClick={() => setRole(v)} aria-pressed={on}
                className={`rounded-xl border p-5 text-left transition-colors ${focus} ${on ? "border-ev-cobalt bg-ev-cobaltsoft" : "border-ev-rule bg-ev-card hover:border-ev-ink/40"}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[17px] font-semibold">{t}</span>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${on ? "border-ev-cobalt bg-ev-cobalt text-white" : "border-ev-rule"}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                </div>
                <div className="mt-1 text-[14px] text-ev-muted">{d}</div>
              </button>
            );
          })}
        </div>
      </Section>

      {s.role === "user" && (
        <Section title="Your name">
          <input autoFocus className={`${inputCls} h-12`} value={s.name} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} placeholder="Full name" autoComplete="name" />
        </Section>
      )}

      {s.role === "expert" && (
        <>
          <Section title="Which one are you?">
            <div className="flex flex-wrap gap-2">
              {MEMBERS.map((m) => (
                <button key={m.id} type="button" onClick={() => pickMember(m.id)} aria-pressed={s.member === m.id}
                  className={`h-11 rounded-full border px-5 text-[15px] font-medium ${focus} ${s.member === m.id ? "border-ev-ink bg-ev-ink text-white" : "border-ev-rule bg-ev-card hover:border-ev-ink/40"}`}>
                  {m.name}
                </button>
              ))}
            </div>
          </Section>
          {s.member && (
            <Section title="Flows you'll review" sub="You'll still do all six tasks. After each website you'll review the flows ticked here. We've left out your own flow.">
              <div className="divide-y divide-ev-rule rounded-xl border border-ev-rule bg-ev-card">
                {(Object.keys(FLOWS) as FlowId[]).map((f) => {
                  const on = s.reviewFlows.includes(f);
                  const owner = MEMBERS.find((m) => m.id === FLOWS[f].owner)!;
                  return (
                    <label key={f} className="flex cursor-pointer items-center gap-3 px-4 py-3.5">
                      <input type="checkbox" checked={on} onChange={() => toggleFlow(f)} className="h-[18px] w-[18px] accent-[#2343D6]" />
                      <span className="flex-1 text-[15px]">{FLOWS[f].name}</span>
                      <span className="text-[13px] text-ev-muted">{SITES[FLOWS[f].site].name}, by {owner.id === s.member ? "you" : owner.name}</span>
                    </label>
                  );
                })}
              </div>
            </Section>
          )}
        </>
      )}
    </>
  );
}

function Intro() {
  const steps = [
    ["Read the task", "Each task describes something you want to get done. Any details you need, like an address, are given to you."],
    ["Open the prototype", "It opens in a new tab. Do the task there the way you normally would. If you get stuck, you can stop; that tells us something too."],
    ["Come back and rate it", "Return to this tab and say how easy or difficult the task was."],
  ];
  return (
    <>
      <H1>How it works</H1>
      <ol className="mt-10 space-y-8">
        {steps.map(([t, d], i) => (
          <li key={t} className="grid grid-cols-[44px_1fr] gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-ev-ink text-[17px] font-bold tabular-nums">{i + 1}</span>
            <div className="pt-1.5">
              <div className="text-[18px] font-semibold">{t}</div>
              <p className="mt-1 text-[16px] leading-relaxed text-ev-muted">{d}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-12 rounded-xl bg-ev-wash p-6 text-[15px] leading-relaxed">
        <ul className="list-disc space-y-2 pl-5">
          <li>Use a laptop or desktop. The prototypes are built for large screens.</li>
          <li>The prototypes are in Arabic, like the real websites.</li>
          <li>Nothing you enter is sent anywhere or charged.</li>
          <li>Your answers are saved in this browser as you go, so you can close the tab and come back later.</li>
        </ul>
      </div>
    </>
  );
}

/* task */

function TaskPage({ task, n, s, update }: { task: Task; n: number; s: Session; update: Upd }) {
  const site: SiteId = FLOWS[task.flow].site;
  const th = SITE_THEME[site];
  const rec = s.tasks[task.id] ?? { opens: 0 };
  const set = (patch: Partial<typeof rec>) => update((x) => ({ ...x, tasks: { ...x.tasks, [task.id]: { ...(x.tasks[task.id] ?? { opens: 0 }), ...patch } } }));

  const open = () => {
    const first = !rec.firstOpen;
    const prep = first ? task.prepare?.() ?? undefined : undefined;
    window.open(START[task.id], "eval-prototype");
    set({ opens: rec.opens + 1, ...(first ? { firstOpen: Date.now(), prep: prep ?? {} } : {}) });
  };

  return (
    <>
      <div className="text-[15px] font-medium text-ev-muted">Task {n} of {TASKS.length}</div>
      <H1>{task.title}</H1>

      <div className="mt-8 overflow-hidden rounded-2xl" style={{ background: th.bg, color: th.ink }}>
        <div className="flex items-center gap-2.5 px-7 pt-6 text-[14px] font-medium opacity-80">
          <img src={th.mark} alt="" className="h-5 w-5 rounded" /> {th.label} prototype
        </div>
        <div className="space-y-3 px-7 pt-4 text-[19px] leading-[1.5]">
          {task.scenario.map((p) => <p key={p}>{p}</p>)}
        </div>
        {task.details && (
          <div className="mx-7 mt-6 grid gap-x-8 gap-y-5 rounded-xl p-5 sm:grid-cols-2" style={{ background: th.soft }}>
            {task.details.map((d) => (
              <div key={d.label}>
                <div className="text-[13px] font-semibold opacity-70">{d.label}</div>
                <dl className="mt-1.5 space-y-1 text-[15px]">
                  {d.rows.map(([k, v]) => (
                    <div key={k} className="flex gap-3"><dt className="w-[118px] shrink-0 opacity-70">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-4 px-7 pb-7 pt-7">
          <button onClick={open} className={`inline-flex h-12 items-center gap-2 rounded-lg px-6 text-[16px] font-semibold transition hover:brightness-110 ${focus}`} style={{ background: th.btn, color: th.btnInk }}>
            {rec.firstOpen ? "Open it again" : `Open the ${th.label} prototype`} <ExternalLink size={17} />
          </button>
          <span className="text-[14px] opacity-75">{rec.firstOpen ? "Opened in a new tab. Come back here when you're done." : "Opens in a new tab"}</span>
        </div>
      </div>

      <div className={`transition-opacity ${rec.firstOpen ? "" : "pointer-events-none opacity-40"}`} aria-disabled={!rec.firstOpen}>
        <Section title={SEQ_Q}>
          <Scale name={SEQ_Q} from={1} to={7} value={rec.seq} onChange={(v) => set({ seq: v })} labels={["Very difficult", "Very easy"]} />
        </Section>
        <Section title="Was anything confusing or unexpected?" sub="Optional">
          <textarea rows={3} className={`${inputCls} py-3 leading-relaxed`} value={rec.comment ?? ""} onChange={(e) => set({ comment: e.target.value })} />
        </Section>
      </div>
    </>
  );
}

/* SUS */

function SusPage({ site, s, update }: { site: SiteId; s: Session; update: Upd }) {
  const ans = s.sus[site] ?? Array(10).fill(null);
  const set = (i: number, v: number) => update((x) => {
    const a = [...(x.sus[site] ?? Array(10).fill(null))]; a[i] = v;
    return { ...x, sus: { ...x.sus, [site]: a } };
  });
  const taskNums = TASKS.map((t, i) => (FLOWS[t.flow].site === site ? i + 1 : 0)).filter(Boolean);
  const labels = ["Strongly disagree", "", "", "", "Strongly agree"];
  return (
    <>
      <div className="text-[15px] font-medium text-ev-muted">{SITES[site].name}, tasks {taskNums[0]}–{taskNums[taskNums.length - 1]}</div>
      <H1>What did you think of the {SITES[site].name} prototype?</H1>
      <Lead>How much do you agree with each statement? Go with your first reaction.</Lead>

      <div className="mt-10">
        <div className="sticky top-0 z-10 hidden grid-cols-[1fr_repeat(5,52px)] items-end gap-1 border-b border-ev-rule bg-ev-paper py-3 text-center text-[12px] leading-tight text-ev-muted sm:grid">
          <span />
          {labels.map((l, i) => <span key={i} className="px-0.5">{l || i + 1}</span>)}
        </div>
        <ol>
          {SUS.map((q, i) => (
            <li key={q} className="grid gap-3 border-b border-ev-rule py-4 sm:grid-cols-[1fr_repeat(5,52px)] sm:items-center sm:gap-1">
              <span className="pr-4 text-[16px] leading-snug"><span className="mr-2 tabular-nums text-ev-faint">{i + 1}.</span>{q}</span>
              <div role="radiogroup" aria-label={q} className="contents">
                <div className="flex gap-1.5 sm:contents">
                  {[1, 2, 3, 4, 5].map((v) => {
                    const on = ans[i] === v;
                    return (
                      <button key={v} type="button" role="radio" aria-checked={on} aria-label={`${v}${labels[v - 1] ? `, ${labels[v - 1]}` : ""}`} onClick={() => set(i, v)}
                        className={`flex h-11 flex-1 items-center justify-center rounded-lg sm:mx-auto sm:h-10 sm:w-10 sm:flex-none sm:rounded-full ${focus}`}>
                        <span className={`flex h-10 w-full items-center justify-center rounded-lg border text-[14px] font-semibold tabular-nums transition-colors sm:h-[26px] sm:w-[26px] sm:rounded-full sm:text-[0px] ${on ? "border-ev-cobalt bg-ev-cobalt text-white sm:shadow-[inset_0_0_0_4px_#fff]" : "border-ev-faint/60 bg-ev-card hover:border-ev-ink"}`}>
                          {v}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

/* expert review */

function ReviewPage({ flow, s, update }: { flow: FlowId; s: Session; update: Upd }) {
  const f = FLOWS[flow];
  const th = SITE_THEME[f.site];
  const r: Review = s.reviews[flow] ?? emptyReview();
  const set = (fn: (r: Review) => Review) => update((x) => ({ ...x, reviews: { ...x.reviews, [flow]: fn(x.reviews[flow] ?? emptyReview()) } }));
  const owner = MEMBERS.find((m) => m.id === f.owner)!;

  const setIssue = (id: string, patch: Partial<Issue>) => set((r) => ({ ...r, issues: r.issues.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const addIssue = () => set((r) => ({ ...r, issues: [...r.issues, { id: Math.random().toString(36).slice(2, 8), screen: "", text: "", heuristic: null, severity: null, fix: "" }] }));

  return (
    <>
      <div className="text-[15px] font-medium text-ev-muted">Expert review, {SITES[f.site].name}</div>
      <H1>{f.name}</H1>
      <Lead>Designed by {owner.name}. Go through the flow on your own, without talking it over with the group first.</Lead>
      <button onClick={() => window.open(f.start, "eval-prototype")} className={`mt-6 inline-flex h-11 items-center gap-2 rounded-lg px-5 text-[15px] font-semibold ${focus}`} style={{ background: th.bg, color: th.ink }}>
        <img src={th.mark} alt="" className="h-4 w-4 rounded" /> Open this flow <ExternalLink size={15} />
      </button>

      <Section title="Are the original problems fixed?" sub="These are the problems we found on the live website. Check each one on the prototype.">
        <ul className="divide-y divide-ev-rule rounded-xl border border-ev-rule bg-ev-card">
          {f.flaws.map((fl) => {
            const v = r.flaws[fl.id] ?? {};
            return (
              <li key={fl.id} className="p-5">
                <div className="flex gap-3">
                  <span className={`mt-0.5 h-fit shrink-0 rounded px-1.5 py-0.5 text-[12px] font-semibold ${fl.kind === "minor" ? "bg-ev-wash text-ev-muted" : "bg-ev-ink text-white"}`}>{fl.kind === "minor" ? "Minor" : "Major"}</span>
                  <p className="text-[15px] leading-snug">{fl.text}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 pl-[58px]">
                  <Segments<FlawStatus> name={fl.text} value={v.status} onChange={(st) => set((r) => ({ ...r, flaws: { ...r.flaws, [fl.id]: { ...v, status: st } } }))}
                    options={[{ v: "fixed", label: "Fixed", tone: "ok" }, { v: "partly", label: "Partly", tone: "warn" }, { v: "not", label: "Not fixed", tone: "bad" }]} />
                  {v.status && v.status !== "fixed" && (
                    <input className={`${inputCls} h-9 min-w-[220px] flex-1 text-[14px]`} placeholder="What's still wrong?" value={v.note ?? ""}
                      onChange={(e) => set((r) => ({ ...r, flaws: { ...r.flaws, [fl.id]: { ...v, note: e.target.value } } }))} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="How well does the flow follow each heuristic?" sub="1 means it clearly breaks the heuristic; 5 means it fully follows it.">
        <ol className="space-y-6">
          {HEURISTICS.map((h, i) => (
            <li key={h.name} className="grid gap-3 sm:grid-cols-[1fr_250px] sm:items-center sm:gap-6">
              <div>
                <div className="text-[15px] font-semibold"><span className="mr-1.5 tabular-nums text-ev-faint">{i + 1}.</span>{h.name}</div>
                <div className="mt-0.5 text-[14px] leading-snug text-ev-muted">{h.hint}</div>
              </div>
              <Scale name={h.name} size="sm" from={1} to={5} value={r.heuristics[i]} onChange={(v) => set((r) => { const a = [...r.heuristics]; a[i] = v; return { ...r, heuristics: a }; })} />
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Problems you found" sub="Add each problem on its own, even small ones. Leave this empty only if you really found none.">
        <div className="space-y-4">
          {r.issues.map((it, k) => (
            <div key={it.id} className="rounded-xl border border-ev-rule bg-ev-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-semibold">Problem {k + 1}</span>
                <button onClick={() => set((r) => ({ ...r, issues: r.issues.filter((x) => x.id !== it.id) }))} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[14px] text-ev-muted hover:text-ev-bad ${focus}`}>
                  <Trash2 size={15} /> Remove
                </button>
              </div>
              <div className="mt-4 grid gap-4">
                <Field label="Where"><input className={`${inputCls} h-11`} placeholder="Screen or step, e.g. results page, mileage filter" value={it.screen} onChange={(e) => setIssue(it.id, { screen: e.target.value })} /></Field>
                <Field label="What's the problem?"><textarea rows={2} className={`${inputCls} py-2.5`} value={it.text} onChange={(e) => setIssue(it.id, { text: e.target.value })} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Heuristic it breaks">
                    <select className={`${inputCls} h-11`} value={it.heuristic ?? ""} onChange={(e) => setIssue(it.id, { heuristic: e.target.value === "" ? null : Number(e.target.value) })}>
                      <option value="">Choose…</option>
                      {HEURISTICS.map((h, i) => <option key={h.name} value={i}>{i + 1}. {h.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Severity">
                    <select className={`${inputCls} h-11`} value={it.severity ?? ""} onChange={(e) => setIssue(it.id, { severity: e.target.value === "" ? null : Number(e.target.value) })}>
                      <option value="">Choose…</option>
                      {SEVERITY.map((sv) => <option key={sv.v} value={sv.v}>{sv.v}. {sv.label}</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="Suggested fix" hint="Optional"><input className={`${inputCls} h-11`} value={it.fix} onChange={(e) => setIssue(it.id, { fix: e.target.value })} /></Field>
              </div>
            </div>
          ))}
          <Button kind="line" onClick={addIssue}><span className="inline-flex items-center gap-2"><Plus size={17} /> Add a problem</span></Button>
        </div>
      </Section>
    </>
  );
}

/* wrap-up */

function Final({ s, update }: { s: Session; update: Upd }) {
  const q: [keyof Session["final"], string][] = [
    ["useful", "What did you find most useful?"],
    ["confusing", "What was most confusing or frustrating?"],
    ["change", "If you could change one thing, what would it be?"],
  ];
  return (
    <>
      <H1>Anything else you'd like to tell us?</H1>
      <Lead>About either prototype. These are optional, but even a sentence helps.</Lead>
      {q.map(([k, label]) => (
        <Section key={k} title={label}>
          <textarea rows={3} className={`${inputCls} py-3 leading-relaxed`} value={s.final[k] ?? ""} onChange={(e) => update((x) => ({ ...x, final: { ...x.final, [k]: e.target.value } }))} />
        </Section>
      ))}
    </>
  );
}

function Done({ s, restart }: { s: Session; restart: () => void }) {
  return (
    <div className="pt-6">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-ev-ok text-white"><Check size={28} strokeWidth={3} /></div>
      <div className="mt-8"><H1>Thank you, {s.name.split(" ")[0]}.</H1></div>
      <Lead>Your answers have been sent. You can close this tab.</Lead>
      <button onClick={restart} className={`mt-16 inline-flex items-center gap-2 text-[14px] text-ev-muted hover:text-ev-ink ${focus}`}>
        <RotateCcw size={14} /> Start a new response on this computer
      </button>
    </div>
  );
}
