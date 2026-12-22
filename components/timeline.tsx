"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { StageId } from "@/lib/types";
import { EASE } from "./motion";

export interface StageState {
  id: StageId;
  status: "start" | "done" | "error";
  detail?: string;
  ms?: number;
  startedAt: number;
}

const LABELS: Record<StageId, string> = {
  input: "Input",
  github: "GitHub ingestion",
  osv: "OSV.dev lookup",
  scan: "Reachability scan",
  triage: "AI triage",
};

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
  return (
    <ol className="grid gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-5" aria-live="polite">
      {(Object.keys(LABELS) as StageId[]).map((id, i) => {
        const s = stages.find((x) => x.id === id);
        return (
          <li key={id} className="min-h-24 bg-card p-3">
            <AnimatePresence>
              {s ? (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
                  <div className="flex items-center gap-2">
                    <span className="flex size-4 items-center justify-center">
                      {s.status === "start" && (
                        <motion.span
                          className="size-2 rounded-full bg-foreground"
                          animate={{ opacity: [1, 0.25, 1], scale: [1, 0.75, 1] }}
                          transition={{ duration: 1.1, repeat: Infinity }}
                        />
                      )}
                      {s.status === "done" && (
                        <svg viewBox="0 0 16 16" className="size-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2">
                          <motion.path d="M3 8.5l3.2 3L13 4.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, ease: EASE }} />
                        </svg>
                      )}
                      {s.status === "error" && <X className="size-4 text-red-400" />}
                    </span>
                    <span className="text-sm font-medium">{LABELS[id]}</span>
                  </div>
                  <div className="tabular mt-2 font-mono text-xs text-muted-foreground">
                    {s.status === "start" ? <Elapsed since={s.startedAt} /> : `${s.ms ?? 0} ms`}
                  </div>
                  {s.detail && <p className="mt-1 text-xs break-words text-muted-foreground">{s.detail}</p>}
                </motion.div>
              ) : (
                <div className="flex items-center gap-2 text-sm text-zinc-600">
                  <span className="tabular flex size-4 items-center justify-center font-mono text-xs">{i + 1}</span>
                  {LABELS[id]}
                </div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ol>
  );
}
