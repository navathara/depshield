"use client";

import { motion } from "framer-motion";
import type { Severity, TriageResult } from "@/lib/types";
import { EASE, Rise, Ticker } from "./motion";

const card = "rounded-lg border bg-card p-5";
const R = 42;
const C = 2 * Math.PI * R;

function Ring({ fraction, color, children }: { fraction: number; color: string; children: React.ReactNode }) {
  return (
    <div className="relative size-28 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="#27272a" strokeWidth="8" />
        <motion.circle
          cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="8" strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - fraction) }}
          transition={{ duration: 1.1, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-2xl font-semibold">{children}</div>
    </div>
  );
}

export function Metrics({ result }: { result: TriageResult }) {
  const items = result.triageItems;
  const reachable = items.filter((i) => i.reachability === "REACHABLE").length;
  const dev = items.filter((i) => i.reachability === "DEV_ONLY").length;
  const noise = items.filter((i) => i.reachability === "LIKELY_NOISE").length;
  const score = result.overallRiskScore;
  const scoreColor = score >= 70 ? "#f87171" : score >= 35 ? "#fbbf24" : "#34d399";
  const severities: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Rise className={card}>
        <h2 className="text-sm text-muted-foreground">Risk score</h2>
        <div className="mt-3 flex items-center gap-5">
          <Ring fraction={score / 100} color={scoreColor}><Ticker value={score} /></Ring>
          <dl className="space-y-1 text-sm">
            <div><dt className="inline text-muted-foreground">Packages </dt><dd className="tabular inline font-mono">{result.totalDeps}</dd></div>
            <div><dt className="inline text-muted-foreground">Advisories </dt><dd className="tabular inline font-mono">{result.totalAdvisories}</dd></div>
            <div><dt className="inline text-muted-foreground">Triaged </dt><dd className="tabular inline font-mono">{items.length}</dd></div>
          </dl>
        </div>
      </Rise>
      <Rise delay={0.08} className={card}>
        <h2 className="text-sm text-muted-foreground">Reachable vs. noise</h2>
        <div className="mt-3 flex items-center gap-5">
          <Ring fraction={items.length ? reachable / items.length : 0} color="#f87171"><Ticker value={reachable} /></Ring>
          <dl className="space-y-1 text-sm">
            <div><dt className="inline text-red-400">Reachable </dt><dd className="inline font-mono"><Ticker value={reachable} /></dd></div>
            <div><dt className="inline text-amber-400">Dev only </dt><dd className="inline font-mono"><Ticker value={dev} /></dd></div>
            <div><dt className="inline text-zinc-400">Likely noise </dt><dd className="inline font-mono"><Ticker value={noise} /></dd></div>
          </dl>
        </div>
      </Rise>
      <Rise delay={0.16} className={card}>
        <h2 className="text-sm text-muted-foreground">Triaged vs. reachable, by severity</h2>
        <div className="mt-3 space-y-2">
          {severities.map((sev, i) => {
            const all = items.filter((x) => x.severity === sev);
            const hot = all.filter((x) => x.reachability === "REACHABLE").length;
            const width = (n: number) => `${items.length ? (n / items.length) * 100 : 0}%`;
            return (
              <div key={sev} className="flex items-center gap-2 text-xs">
                <span className="w-16 text-muted-foreground capitalize">{sev.toLowerCase()}</span>
                <div className="relative h-2 flex-1 bg-zinc-900">
                  {[{ n: all.length, c: "bg-zinc-600" }, { n: hot, c: "bg-red-400" }].map((b) => (
                    <motion.div key={b.c} className={`absolute inset-y-0 left-0 ${b.c}`} initial={{ width: 0 }} animate={{ width: width(b.n) }} transition={{ duration: 0.9, delay: i * 0.05, ease: EASE }} />
                  ))}
                </div>
                <span className="tabular w-10 text-right font-mono">{hot}/{all.length}</span>
              </div>
            );
          })}
        </div>
      </Rise>
    </div>
  );
}
