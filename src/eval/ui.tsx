import type { ReactNode } from "react";
import type { SiteId } from "./study";

/** Shared pieces for the evaluation form and results page. */

export const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ev-cobalt focus-visible:ring-offset-2 focus-visible:ring-offset-ev-paper";

export function Button({ children, onClick, disabled, kind = "primary", type = "button", className = "" }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; kind?: "primary" | "quiet" | "line"; type?: "button" | "submit"; className?: string;
}) {
  const k = {
    primary: "bg-ev-cobalt text-white hover:bg-ev-cobaltdeep disabled:bg-ev-rule disabled:text-ev-faint",
    quiet: "text-ev-ink hover:bg-ev-wash disabled:text-ev-faint",
    line: "border border-ev-ink/20 text-ev-ink hover:border-ev-ink/50 disabled:text-ev-faint",
  }[kind];
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`h-11 px-5 rounded-lg text-[15px] font-semibold transition-colors disabled:cursor-not-allowed ${k} ${focus} ${className}`}>
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[15px] font-semibold">{label}</span>
      {hint && <span className="block text-[14px] text-ev-muted mt-0.5">{hint}</span>}
      <span className="block mt-2">{children}</span>
    </label>
  );
}

export const inputCls = `w-full rounded-lg border border-ev-rule bg-ev-card px-3.5 text-[16px] placeholder:text-ev-faint focus:border-ev-cobalt focus:outline-none focus:ring-2 focus:ring-ev-cobalt/25`;

/** A row of numbered buttons acting as one radio group. */
export function Scale({ value, onChange, from, to, labels, size = "lg", name }: {
  value?: number | null; onChange: (v: number) => void; from: number; to: number; labels?: [string, string]; size?: "lg" | "sm"; name: string;
}) {
  const nums = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const box = size === "lg" ? "h-14 text-[18px]" : "h-10 text-[15px]";
  return (
    <div>
      <div role="radiogroup" aria-label={name} className="flex gap-1.5">
        {nums.map((n) => {
          const on = value === n;
          return (
            <button key={n} type="button" role="radio" aria-checked={on} onClick={() => onChange(n)}
              className={`flex-1 rounded-lg border font-semibold tabular-nums transition-colors ${box} ${focus} ${on ? "border-ev-cobalt bg-ev-cobalt text-white" : "border-ev-rule bg-ev-card text-ev-ink hover:border-ev-ink/40"}`}>
              {n}
            </button>
          );
        })}
      </div>
      {labels && (
        <div className="mt-2 flex justify-between text-[13px] text-ev-muted">
          <span>{labels[0]}</span><span>{labels[1]}</span>
        </div>
      )}
    </div>
  );
}

/** Segmented single choice with text options. */
export function Segments<T extends string | number>({ value, onChange, options, name }: {
  value?: T | null; onChange: (v: T) => void; options: { v: T; label: string; tone?: "ok" | "warn" | "bad" }[]; name: string;
}) {
  const tone = { ok: "bg-ev-ok text-white", warn: "bg-ev-warn text-white", bad: "bg-ev-bad text-white" };
  return (
    <div role="radiogroup" aria-label={name} className="inline-flex rounded-lg border border-ev-rule bg-ev-card p-0.5">
      {options.map((o) => {
        const on = value === o.v;
        return (
          <button key={String(o.v)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.v)}
            className={`h-9 px-3.5 rounded-md text-[14px] font-medium transition-colors ${focus} ${on ? (o.tone ? tone[o.tone] : "bg-ev-ink text-white") : "text-ev-muted hover:text-ev-ink"}`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const SITE_THEME: Record<SiteId, { bg: string; ink: string; soft: string; btn: string; btnInk: string; mark: string; label: string }> = {
  spl: { bg: "#1f4651", ink: "#FFFFFF", soft: "rgba(255,255,255,0.08)", btn: "#00bfdc", btnInk: "#0b2a31", mark: "/favicons/spl.png", label: "Saudi Post" },
  haraj: { bg: "#1e1f2c", ink: "#E8E8F0", soft: "rgba(255,255,255,0.06)", btn: "#3b7ddd", btnInk: "#FFFFFF", mark: "/favicons/haraj.svg", label: "Haraj" },
};
