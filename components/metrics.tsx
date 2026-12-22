"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { Severity, TriageResult } from "@/lib/types";
import { Ticker } from "./motion";
import { Panel } from "./panel";

const R = 40;
const C = 2 * Math.PI * R;
const SWEEP = 0.75;
const GROW = { type: "spring", duration: 1.2, bounce: 0.15 } as const;
const SEVERITIES: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];

function Gauge({ score }: { score: number | null }) {
  const reduced = useReducedMotion();
  const color = score === null ? "var(--mark)" : score >= 70 ? "var(--signal)" : score >= 35 ? "var(--amber)" : "var(--emerald)";
  const band = score === null ? "Awaiting scan" : score >= 70 ? "Severe exposure" : score >= 35 ? "Elevated" : "Low exposure";
  return (
    <div className="flex flex-col items-center">
      <div className="relative size-32 short:size-28" role="img" aria-label={score === null ? "No risk score yet" : `Risk score ${score} of 100, ${band}`}>
        <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
          {Array.from({ length: 31 }, (_, i) => (
            <line key={i} x1="50" y1="1" x2="50" y2={i % 5 ? 3 : 5} stroke="var(--mark)" strokeWidth="0.7" transform={`rotate(${-135 + i * 9} 50 50)`} />
          ))}
          <g transform="rotate(135 50 50)" fill="none" strokeWidth="6">
            <circle cx="50" cy="50" r={R} stroke="var(--muted)" strokeDasharray={`${C * SWEEP} ${C}`} />
            {score !== null && score > 0 && (
              <motion.circle
                cx="50" cy="50" r={R} stroke={color}
                initial={{ strokeDasharray: `0 ${C}` }}
                animate={{ strokeDasharray: `${C * SWEEP * (score / 100)} ${C}` }}
                transition={reduced ? { duration: 0 } : GROW}
              />
            )}
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-4xl leading-none font-semibold tracking-tight">{score === null ? <span className="text-faint">--</span> : <Ticker value={score} />}</span>
          <span className="eyebrow mt-1">/ 100</span>
        </div>
      </div>
      <p className="eyebrow -mt-2 flex items-center gap-1.5 text-center">
        <span className="size-1.5 shrink-0" style={{ background: color }} />
        {band}
      </p>
    </div>
  );
}

export function Metrics({ result }: { result: TriageResult | null }) {
  const items = result?.triageItems ?? [];
  const count = (r: string) => items.filter((i) => i.reachability === r).length;
  const split = [
    { label: "Reachable", n: count("REACHABLE"), color: "var(--signal)" },
    { label: "Dev only", n: count("DEV_ONLY"), color: "var(--amber)" },
    { label: "Likely noise", n: count("LIKELY_NOISE"), color: "var(--emerald)" },
  ];
  const max = Math.max(1, ...SEVERITIES.map((s) => items.filter((i) => i.severity === s).length));
  const value = (n: number) => (result ? <Ticker value={n} /> : <span className="text-faint">--</span>);

  return (
    <>
      <div className="grid min-w-0 shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 short:gap-2">
        <Panel id="03" title="Risk score" className="min-w-0">
          <div className="flex flex-1 items-center justify-center p-2 short:p-1">
            <Gauge score={result ? result.overallRiskScore : null} />
          </div>
        </Panel>
        <Panel id="04" title="Reachable vs. noise" className="min-w-0">
          <div className="flex flex-1 flex-col justify-center gap-2 p-3 short:gap-1.5 short:p-2">
            <div className="flex h-2.5 gap-0.5 bg-muted" aria-hidden>
              {split.filter((s) => s.n).map((s) => (
                <motion.div
                  key={s.label}
                  title={`${s.label}: ${s.n}`}
                  style={{ flexGrow: s.n, flexBasis: 0, background: s.color, originX: 0 }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={GROW}
                />
              ))}
            </div>
            <dl className="space-y-0.5 text-sm">
              {split.map((s) => (
                <div key={s.label} className="flex items-center gap-2">
                  <span aria-hidden className="size-2" style={{ background: s.color }} />
                  <dt className="text-muted-foreground">{s.label}</dt>
                  <dd className="ml-auto font-mono">{value(s.n)}</dd>
                </div>
              ))}
            </dl>
            <dl className="flex flex-wrap justify-between gap-x-2 gap-y-1 border-t pt-2">
              {([["Packages", result?.totalDeps], ["Advisories", result?.totalAdvisories], ["Reviewed", result && items.length]] as const).map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="eyebrow tracking-normal!">{k}</dt>
                  <dd className="font-mono text-base">{value(v ?? 0)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Panel>
      </div>
      <Panel
        id="05"
        title="Severity"
        aside={
          <span className="eyebrow flex gap-3">
            <span className="flex items-center gap-1"><span className="size-2 bg-(--mark)" />Reviewed</span>
            <span className="flex items-center gap-1"><span className="size-2 bg-(--signal)" />Reachable</span>
          </span>
        }
        className="lg:flex-1"
      >
        <div className="flex flex-1 flex-col justify-evenly gap-1.5 px-3 py-2 short:gap-0.5 short:py-1">
          {SEVERITIES.map((sev) => {
            const all = items.filter((x) => x.severity === sev);
            const hot = all.filter((x) => x.reachability === "REACHABLE").length;
            return (
              <div key={sev} className="flex items-center gap-3 text-xs" title={`${sev}: ${hot} reachable of ${all.length} reviewed`}>
                <span className="w-16 text-muted-foreground capitalize">{sev.toLowerCase()}</span>
                <div className="relative h-2 flex-1 bg-muted">
                  {[{ n: all.length, c: "bg-(--mark)" }, { n: hot, c: "bg-(--signal)" }].map((b) => (
                    <motion.div key={b.c} className={`absolute inset-y-0 left-0 w-full origin-left rounded-r-sm ${b.c}`} initial={{ scaleX: 0 }} animate={{ scaleX: b.n / max }} transition={GROW} />
                  ))}
                </div>
                <span className="tabular w-12 text-right font-mono">{result ? `${hot}/${all.length}` : "--"}</span>
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}
