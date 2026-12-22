"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { StageId } from "@/lib/types";
import { SPRING } from "./motion";
import { Panel } from "./panel";

export interface StageState {
  id: StageId;
  status: "start" | "done" | "error";
  detail?: string;
  ms?: number;
  startedAt: number;
}

const STAGES: [StageId, string][] = [
  ["input", "Input"],
  ["github", "GitHub ingestion"],
  ["osv", "OSV.dev lookup"],
  ["scan", "Reachability scan"],
  ["triage", "Finding Analysis"],
];

function Elapsed({ since }: { since: number }) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      setMs(Math.round(performance.now() - since));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [since]);
  return <>{ms} ms</>;
}

export function Timeline({ stages }: { stages: StageState[] }) {
  const done = stages.filter((s) => s.status === "done").length;
  const active = stages.some((s) => s.status === "start");
  const failed = stages.some((s) => s.status === "error");
  const total = stages.reduce((n, s) => n + (s.ms ?? 0), 0);
  // The beam reaches the node currently being worked on.
  const progress = Math.min(1, Math.max(0, done - (active || failed ? 0 : 1)) / (STAGES.length - 1));
  const status = failed ? "Fault" : active ? "Scanning" : done === STAGES.length ? "Complete" : "Standby";

  return (
    <Panel
      id="02"
      title="Scan pipeline"
      aside={<span className="eyebrow tabular">{status}{total > 0 && ` · ${total} ms`}</span>}
    >
      {active && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-8 h-px overflow-hidden">
          <div className="scanline h-px w-1/4 bg-linear-to-r from-transparent via-(--signal) to-transparent" />
        </div>
      )}
      <div className="relative px-1 py-2.5 short:py-1.5">
        <div aria-hidden className="absolute top-[1.3rem] short:top-[1.05rem] right-[10%] left-[10%] hidden h-px bg-border md:block">
          <motion.div className="h-px origin-left bg-(--signal)" initial={{ scaleX: 0 }} animate={{ scaleX: progress }} transition={SPRING} />
        </div>
        <ol className="relative grid gap-3 md:grid-cols-5 md:gap-1" aria-live="polite">
          {STAGES.map(([id, label], i) => {
            const s = stages.find((x) => x.id === id);
            const tone = !s ? "border-border text-faint" : s.status === "done" ? "border-(--emerald) text-ok" : "border-(--signal) text-danger";
            return (
              <li key={id} className="flex min-w-0 items-start gap-3 px-2 md:flex-col md:items-center md:gap-1 md:text-center">
                <span className={`relative flex size-6 shrink-0 items-center justify-center border bg-card font-mono text-[11px] ${tone}`}>
                  {s?.status === "start" && (
                    <motion.span className="absolute inset-0 border border-(--signal)" animate={{ scale: [1, 1.7], opacity: [0.8, 0] }} transition={{ duration: 1.1, repeat: Infinity }} />
                  )}
                  {s?.status === "done" ? (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={SPRING}><Check className="size-3.5" /></motion.span>
                  ) : s?.status === "error" ? (
                    <X className="size-3.5" />
                  ) : s ? (
                    <span className="size-1.5 bg-(--signal)" />
                  ) : (
                    i + 1
                  )}
                </span>
                <div className="min-w-0 md:w-full">
                  <p className={`truncate text-xs font-medium ${s ? "" : "text-faint"}`}>{label}</p>
                  <p className="tabular font-mono text-[11px] text-muted-foreground">
                    {!s ? "-- ms" : s.status === "start" ? <Elapsed since={s.startedAt} /> : `${s.ms ?? 0} ms`}
                  </p>
                  <AnimatePresence>
                    {s?.detail && (
                      <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} title={s.detail} className="line-clamp-2 text-[11px] leading-4 break-words text-faint">
                        {s.detail}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Panel>
  );
}
