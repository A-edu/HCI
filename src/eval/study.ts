import { readEvents, type EvalEvent } from "./track";
import { apply, readFilters } from "../haraj/search";

/* ───────────────────────── people & flows ───────────────────────── */

export type MemberId = "abdulaziz" | "mohammed" | "abdullah" | "ahmed";
export type FlowId = "calc" | "biz" | "filters" | "alerts";
export type SiteId = "spl" | "haraj";

export const MEMBERS: { id: MemberId; name: string; flow: FlowId }[] = [
  { id: "abdulaziz", name: "Abdulaziz", flow: "calc" },
  { id: "mohammed", name: "Mohammed", flow: "biz" },
  { id: "abdullah", name: "Abdullah", flow: "filters" },
  { id: "ahmed", name: "Ahmed", flow: "alerts" },
];

export const SITES: Record<SiteId, { name: string }> = {
  spl: { name: "Saudi Post" },
  haraj: { name: "Haraj" },
};

export const FLOWS: Record<FlowId, { site: SiteId; name: string; owner: MemberId; start: string; flaws: { id: string; kind: "minor" | "major"; text: string }[] }> = {
  calc: {
    site: "spl", name: "Price calculator and shipping", owner: "abdulaziz", start: "/spl/calculator",
    flaws: [
      { id: "unit", kind: "minor", text: "The weight can't silently turn into a different value when the unit is changed (e.g. 2 → 0.002 kg)." },
      { id: "size", kind: "major", text: "Parcel size can be entered, and the chargeable weight is shown." },
      { id: "parcel", kind: "major", text: "Only services that fit a parcel are listed (no letter or document services)." },
      { id: "tell", kind: "major", text: "Services can be told apart: each shows a price, an arrival date and what it includes." },
      { id: "rec", kind: "major", text: "The results point out the best value and the fastest option." },
      { id: "ship", kind: "major", text: "You can go from a price straight to shipping (no dead end)." },
    ],
  },
  biz: {
    site: "spl", name: "Shipping for businesses", owner: "mohammed", start: "/spl/business",
    flaws: [
      { id: "tab", kind: "minor", text: "The Business tab opens a page for businesses, not the Individuals page." },
      { id: "labels", kind: "minor", text: "Page titles and links say where they go (no 'Government' tab title, no repeated 'more details' links)." },
      { id: "prices", kind: "major", text: "A business can see services and prices online." },
      { id: "fit", kind: "major", text: "A business is told which option fits its volume, payment method and platform." },
      { id: "signup", kind: "major", text: "A business can sign up online without calling 19992." },
      { id: "large", kind: "major", text: "Large shippers (over 500 a month) have a clear way to request a contract." },
    ],
  },
  filters: {
    site: "haraj", name: "Finding a car with filters", owner: "abdullah", start: "/haraj/filters",
    flaws: [
      { id: "year", kind: "minor", text: "The year filter uses the car's model year, not the ad's tags." },
      { id: "km", kind: "major", text: "The mileage filter leaves out every car over the limit." },
      { id: "parts", kind: "major", text: "Parts and accessories are kept out of the car results." },
      { id: "specs", kind: "major", text: "Results show each car's specs (year, mileage, gear, fuel) without opening the ad." },
      { id: "post", kind: "major", text: "The posting form catches mileage typed in thousands (e.g. 560 instead of 560,000)." },
    ],
  },
  alerts: {
    site: "haraj", name: "Alerts for new listings", owner: "ahmed", start: "/haraj/search?ymin=2025&ymax=2025&kmax=50000",
    flaws: [
      { id: "follow", kind: "minor", text: "'Follow similar listings' says what it follows, and you can still see that you follow it after the message disappears." },
      { id: "create", kind: "major", text: "An 'alert me' option is easy to find at the top of the results." },
      { id: "keep", kind: "major", text: "An alert keeps every filter of the search (e.g. mileage), not just the tag." },
      { id: "receive", kind: "major", text: "Notifications show the car (photo, price, mileage, city) and which alert matched." },
      { id: "manage", kind: "major", text: "Alerts are easy to find and manage: rename, pause, change frequency, delete." },
      { id: "expire", kind: "major", text: "Alerts don't expire without telling you." },
    ],
  },
};

/* ───────────────────────── tasks ───────────────────────── */

export type TaskId = "t1" | "t2" | "t3" | "t4" | "t5" | "t6";
export type Outcome = { success: boolean; detail: Record<string, unknown> };

const ALERTS_KEY = "hj-alerts-v1";
type StoredAlert = { id: string; source: string; freq: string; active: boolean; created: number; crit: Record<string, unknown> };
const readAlerts = (): StoredAlert[] => { try { return JSON.parse(localStorage.getItem(ALERTS_KEY) || "[]"); } catch { return []; } };
const writeAlerts = (a: StoredAlert[]) => { try { localStorage.setItem(ALERTS_KEY, JSON.stringify(a)); } catch { /* ignore */ } };

/** The cars the Haraj tasks are after: model year 2025, ≤ 50,000 km (11 in the prototype's data). */
const TARGET = { ymin: 2025, ymax: 2025, kmax: 50000 };
const targetIds = () => apply(TARGET).map((c) => c.id).sort().join(",");
const sameSet = (crit: Parameters<typeof apply>[0]) => apply(crit).map((c) => c.id).sort().join(",") === targetIds();

const last = (ev: EvalEvent[], type: string) => [...ev].reverse().find((e) => e.type === type);

export type Task = {
  id: TaskId;
  flow: FlowId;
  title: string;
  scenario: string[];
  details?: { label: string; rows: [string, string][] }[];
  /** Runs right before the prototype opens (reset or seed state). Returns extra data kept with the task. */
  prepare?: () => Record<string, unknown> | void;
  evaluate: (since: number, prep: Record<string, unknown>) => Outcome;
};

const you: [string, string][] = [["Name", "Your own name"], ["Mobile", "512345678"], ["Short address", "RRRD2929"]];

export const TASKS: Task[] = [
  {
    id: "t1", flow: "calc", title: "Send a box to Jeddah",
    scenario: [
      "You're in Riyadh and want to send a box to your brother in Jeddah. It weighs 2 kg and measures 40 × 30 × 30 cm.",
      "It has to arrive within 5 days. Find the cheapest option that does, and create the shipment with the box picked up from your home.",
    ],
    details: [
      { label: "You (sender)", rows: you },
      { label: "Your brother (receiver)", rows: [["Name", "Faisal Alharbi"], ["Mobile", "556677889"], ["Short address", "JEDA1234"]] },
    ],
    evaluate: (since) => {
      const e = last(readEvents(since), "spl.shipped");
      if (!e) return { success: false, detail: { reached: "no shipment created" } };
      const kgOk = Number(e.kg) >= 7; // 40×30×30 / 5000 = 7.2 kg chargeable
      const serviceOk = e.service === "exp"; // Economy takes 6 days; Express (5 days) is the cheapest within 5
      const routeOk = e.from === "الرياض" && e.to === "جدة" && e.dest === "domestic" && e.shipType === "parcel";
      const pickupOk = e.handover === "pickup";
      return { success: kgOk && serviceOk && routeOk && pickupOk, detail: { kgOk, serviceOk, routeOk, pickupOk, service: e.service, kg: e.kg, price: e.price, total: e.total } };
    },
  },
  {
    id: "t2", flow: "biz", title: "Sign up your store",
    scenario: [
      "You run a small oud and perfume store on Salla. You ship about 150 orders a month, and most customers pay cash on delivery.",
      "Find the Saudi Post service that suits your store, and sign up for it.",
    ],
    details: [
      { label: "Your business", rows: [["Type", "Freelancer"], ["Freelance licence", "FL-123456789"], ["Store name", "Oud Al-Reem"], ["City", "Riyadh"]] },
      { label: "Contact", rows: [["Name", "Your own name"], ["Mobile", "512345678"], ["Email", "store@example.com"], ["Short address", "RRRD2929"]] },
    ],
    evaluate: (since) => {
      const ev = readEvents(since);
      const e = last(ev, "spl.signup");
      const rec = last(ev, "spl.biz_rec");
      const usedBizTab = ev.some((x) => x.type === "route" && String(x.path).startsWith("/spl/business"));
      if (!e) return { success: false, detail: { reached: "no account created", usedBizTab, recommendation: rec?.kind ?? null } };
      const planOk = e.plan === "ecom";
      const codOk = e.cod === true;
      const platformOk = e.platform === "salla";
      return { success: planOk && codOk && platformOk, detail: { planOk, codOk, platformOk, plan: e.plan, recommendation: rec?.kind ?? null } };
    },
  },
  {
    id: "t3", flow: "filters", title: "Find the right cars",
    scenario: [
      "You want to buy a Toyota from 2025 that has done less than 50,000 km. Haraj is open on its Toyota listings.",
      "Narrow the results down to just those cars.",
    ],
    evaluate: (since) => {
      const views = readEvents(since).filter((e) => e.type === "route" && (e.path === "/haraj/filters" || e.path === "/haraj/search"));
      const hit = views.find((v) => sameSet(readFilters(new URLSearchParams(String(v.search || "")))));
      const lastView = views[views.length - 1];
      return { success: !!hit, detail: { searches: views.length, reachedAt: hit?.t ?? null, lastSearch: lastView?.search ?? null } };
    },
  },
  {
    id: "t4", flow: "filters", title: "Post your car",
    scenario: [
      "You're selling your own car: a 2014 Toyota Hilux that has done 560 thousand km.",
      "Post an ad for it on Haraj. The price and description are up to you.",
    ],
    evaluate: (since) => {
      const ev = readEvents(since);
      const e = last(ev, "haraj.post");
      const warned = ev.some((x) => x.type === "haraj.km_warn");
      if (!e) return { success: false, detail: { reached: "no ad posted", warned } };
      const kmOk = e.km === 560000;
      const carOk = e.what === "car" && e.model === "هايلوكس" && e.year === 2014;
      return { success: kmOk && carOk, detail: { kmOk, carOk, km: e.km, warned } };
    },
  },
  {
    id: "t5", flow: "alerts", title: "Get told about new cars",
    scenario: [
      "Haraj is showing the 2025 Toyotas under 50,000 km you're after, but none of them is quite right.",
      "You can't keep checking the site. Make Haraj let you know about new matching cars, once a day.",
    ],
    prepare: () => { writeAlerts([]); },
    evaluate: (since) => {
      const mine = readAlerts().filter((a) => a.created >= since);
      const ok = mine.find((a) => a.source === "search" && a.freq === "daily" && a.active && sameSet(a.crit));
      const any = mine.find((a) => sameSet(a.crit));
      return { success: !!ok, detail: { alertsCreated: mine.length, rightSearch: !!any, daily: any ? any.freq === "daily" : null, source: any?.source ?? null } };
    },
  },
  {
    id: "t6", flow: "alerts", title: "Pause your alert",
    scenario: [
      "You're travelling for two weeks and don't want car notifications while you're away. You'll want them again when you're back.",
      "Turn off your alert without deleting it.",
    ],
    prepare: () => {
      // Make sure there is an alert to pause, even if the previous task wasn't finished.
      const list = readAlerts();
      let target = list.find((a) => a.source === "search" && sameSet(a.crit));
      if (!target) {
        target = { id: Math.random().toString(36).slice(2, 9), name: "تويوتا 2025 · حتى 50 ألف كم", crit: TARGET, source: "search", freq: "daily", push: true, active: true, created: Date.now() - 60_000, seen: [] } as StoredAlert;
        list.unshift(target);
      } else target.active = true;
      writeAlerts(list);
      return { alertId: target.id };
    },
    evaluate: (_since, prep) => {
      const a = readAlerts().find((x) => x.id === prep.alertId);
      return { success: !!a && a.active === false, detail: { deleted: !a, paused: a ? !a.active : null } };
    },
  },
];

export const START: Record<TaskId, string> = {
  t1: "/spl/calculator",
  t2: "/spl/calculator",
  t3: "/haraj/filters",
  t4: "/haraj/filters",
  t5: "/haraj/search?ymin=2025&ymax=2025&kmax=50000",
  t6: "/haraj/filters",
};

/* ───────────────────────── questionnaires ───────────────────────── */

export const SEQ_Q = "Overall, how difficult or easy was this task?";

export const SUS = [
  "I think that I would like to use this website frequently.",
  "I found the website unnecessarily complex.",
  "I thought the website was easy to use.",
  "I think that I would need the support of a technical person to be able to use this website.",
  "I found the various functions in this website were well integrated.",
  "I thought there was too much inconsistency in this website.",
  "I would imagine that most people would learn to use this website very quickly.",
  "I found the website very cumbersome to use.",
  "I felt very confident using the website.",
  "I needed to learn a lot of things before I could get going with this website.",
];

/** Standard SUS score 0–100 (Brooke, 1996). Null until all 10 are answered. */
export function susScore(a?: (number | null)[]) {
  if (!a || a.length < 10 || a.some((x) => !x)) return null;
  return a.reduce<number>((s, x, i) => s + (i % 2 === 0 ? x! - 1 : 5 - x!), 0) * 2.5;
}

export const HEURISTICS = [
  { name: "Visibility of system status", hint: "The design keeps users informed about what is going on, with timely feedback." },
  { name: "Match between system and the real world", hint: "It speaks the users' language and follows real-world conventions." },
  { name: "User control and freedom", hint: "Users can undo, go back and leave unwanted states easily." },
  { name: "Consistency and standards", hint: "Words, situations and actions mean the same thing throughout, and follow platform conventions." },
  { name: "Error prevention", hint: "It prevents problems from happening, or asks for confirmation first." },
  { name: "Recognition rather than recall", hint: "Options and information are visible, so users don't have to remember them." },
  { name: "Flexibility and efficiency of use", hint: "It works for new users and offers shortcuts for frequent ones." },
  { name: "Aesthetic and minimalist design", hint: "Screens show only what is relevant and needed." },
  { name: "Help users recognize, diagnose, and recover from errors", hint: "Error messages are plain, precise and suggest a fix." },
  { name: "Help and documentation", hint: "Help is available where needed, short and focused on the task." },
];

export const SEVERITY = [
  { v: 0, label: "Not a problem" },
  { v: 1, label: "Cosmetic" },
  { v: 2, label: "Minor" },
  { v: 3, label: "Major" },
  { v: 4, label: "Catastrophe" },
];

/* ───────────────────────── session ───────────────────────── */

export type TaskRecord = { firstOpen?: number; opens: number; lastActivity?: number; finishedAt?: number; timeMs?: number; seq?: number; comment?: string; success?: boolean; detail?: Record<string, unknown>; prep?: Record<string, unknown> };
export type FlawStatus = "fixed" | "partly" | "not";
export type Issue = { id: string; screen: string; text: string; heuristic: number | null; severity: number | null; fix: string };
export type Review = { flaws: Record<string, { status?: FlawStatus; note?: string }>; heuristics: (number | null)[]; issues: Issue[] };

export type Session = {
  id: string;
  name: string;
  role: "user" | "expert" | null;
  member?: MemberId;
  reviewFlows: FlowId[];
  started: number;
  completed?: number;
  page: string;
  tasks: Partial<Record<TaskId, TaskRecord>>;
  sus: Partial<Record<SiteId, (number | null)[]>>;
  reviews: Partial<Record<FlowId, Review>>;
  final: { useful?: string; confusing?: string; change?: string };
};

export const emptyReview = (): Review => ({ flaws: {}, heuristics: Array(10).fill(null), issues: [] });

/* ───────────────────────── page sequence ───────────────────────── */

export type Page =
  | { id: string; kind: "welcome" | "intro" | "final" | "done"; part: string }
  | { id: string; kind: "task"; part: string; task: Task; n: number }
  | { id: string; kind: "sus"; part: string; site: SiteId }
  | { id: string; kind: "review"; part: string; flow: FlowId };

export function pages(s: Session): Page[] {
  const out: Page[] = [
    { id: "welcome", kind: "welcome", part: "Start" },
    { id: "intro", kind: "intro", part: "Start" },
  ];
  (["spl", "haraj"] as SiteId[]).forEach((site) => {
    const part = SITES[site].name;
    TASKS.forEach((t, i) => { if (FLOWS[t.flow].site === site) out.push({ id: t.id, kind: "task", part, task: t, n: i + 1 }); });
    out.push({ id: `sus-${site}`, kind: "sus", part, site });
    if (s.role === "expert")
      (Object.keys(FLOWS) as FlowId[]).forEach((f) => { if (FLOWS[f].site === site && s.reviewFlows.includes(f)) out.push({ id: `review-${f}`, kind: "review", part, flow: f }); });
  });
  out.push({ id: "final", kind: "final", part: "Wrap-up" }, { id: "done", kind: "done", part: "Wrap-up" });
  return out;
}

export function newSession(): Session {
  return { id: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, name: "", role: null, reviewFlows: [], started: Date.now(), page: "welcome", tasks: {}, sus: {}, reviews: {}, final: {} };
}
