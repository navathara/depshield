"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Reachability, Severity, Snippet, TriageItem } from "@/lib/types";
import { EASE, Magnetic, SPRING } from "./motion";

export const SEVERITY_ORDER: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];
const SEV_COLOR: Record<Severity, string> = {
  CRITICAL: "text-danger", HIGH: "text-danger", MEDIUM: "text-warn", LOW: "text-muted-foreground", UNKNOWN: "text-faint",
};
const REACH: Record<Reachability, { label: string; cls: string; bar: string }> = {
  REACHABLE: { label: "Reachable", cls: "border-(--signal)/50 text-danger", bar: "bg-(--signal)" },
  DEV_ONLY: { label: "Dev only", cls: "border-(--amber)/50 text-warn", bar: "bg-(--amber)" },
  LIKELY_NOISE: { label: "Likely noise", cls: "border-(--emerald)/50 text-ok", bar: "bg-(--emerald)" },
};

export function advisoryUrl(id: string) {
  return `https://osv.dev/vulnerability/${encodeURIComponent(id)}`;
}

export function useCopy() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 1800);
  };
  return { state, copy };
}

const TOKEN = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(import|export|from|require|const|let|var|function|return|await|async|new|if|else|class|default|type)\b|\b(\d+(?:\.\d+)?)\b/g;

function highlight(line: string) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    out.push(line.slice(last, m.index));
    const cls = m[1] ? "tok-c" : m[2] ? "tok-s" : m[3] ? "tok-k" : "tok-n";
    out.push(<span key={m.index} className={cls}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(line.slice(last));
  return out;
}

function Code({ snippet }: { snippet: Snippet }) {
  const lines = snippet.code.split("\n");
  const first = snippet.line > 1 ? snippet.line - 1 : 1;
  return (
    <div className="overflow-hidden border bg-well">
      <div className="tabular border-b px-4 py-2 font-mono text-xs break-all text-muted-foreground">{snippet.file}:{snippet.line}</div>
      <pre className="overflow-x-auto py-3 font-mono text-xs leading-6 short:py-2 short:leading-5">
        {lines.map((l, i) => (
          <div key={i} className={`flex px-4 ${first + i === snippet.line ? "bg-(--signal)/10" : ""}`}>
            <span className="tabular w-10 shrink-0 text-faint select-none">{first + i}</span>
            <code>{highlight(l)}</code>
          </div>
        ))}
      </pre>
    </div>
  );
}

function Row({ item, open, onToggle }: { item: TriageItem; open: boolean; onToggle: () => void }) {
  const { state, copy } = useCopy();
  const runnable = !item.fixCommand.startsWith("#");
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="relative border-b last:border-b-0">
      <span aria-hidden className={`absolute inset-y-0 left-0 w-0.5 ${open ? REACH[item.reachability].bar : ""}`} />
      <button
        data-row
        onClick={onToggle}
        aria-expanded={open}
        className="grid w-full cursor-pointer grid-cols-[1rem_1fr_auto] items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60 sm:grid-cols-[1rem_minmax(0,1.3fr)_minmax(0,1.4fr)_5rem_6.5rem]"
      >
        <motion.span animate={{ rotate: open ? 90 : 0 }}><ChevronRight className="size-4 text-faint" /></motion.span>
        <span className="truncate font-medium">{item.package} <span className="tabular font-mono text-xs text-muted-foreground">{item.version}</span></span>
        <span className="tabular hidden truncate font-mono text-xs text-muted-foreground sm:block">{item.advisoryId}</span>
        <span className={`hidden font-mono text-[11px] tracking-wider sm:block ${SEV_COLOR[item.severity]}`}>{item.severity}</span>
        <span className={`justify-self-end border px-1.5 py-0.5 text-xs whitespace-nowrap ${REACH[item.reachability].cls}`}>{REACH[item.reachability].label}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="space-y-3 px-4 pt-2 pb-4 sm:pl-10 short:space-y-2 short:pt-1 short:pb-3">
              <p className="selectable text-sm leading-6">{item.rationale}</p>
              <p className="text-xs text-muted-foreground">
                Severity <span className={SEV_COLOR[item.severity]}>{item.severity}</span>. Upgrade breaking-change risk: {item.breakingChangeRisk}.{" "}
                <a href={advisoryUrl(item.advisoryId)} target="_blank" rel="noreferrer" className="tabular font-mono underline underline-offset-2">{item.advisoryId}</a>
              </p>
              {item.snippet ? <Code snippet={item.snippet} /> : <p className="font-mono text-xs text-muted-foreground">{item.evidence}</p>}
              <div className="flex items-center gap-2 border bg-well py-1 pr-1 pl-3">
                <code className="tabular flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap">{item.fixCommand}</code>
                {runnable && (
                  <Magnetic>
                    <button onClick={() => copy(item.fixCommand)} className="flex cursor-pointer items-center gap-1.5 border bg-card px-2 py-1 text-xs hover:bg-muted">
                      {state === "copied" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}
                    </button>
                  </Magnetic>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

const RANK: Record<Reachability, number> = { REACHABLE: 0, DEV_ONLY: 1, LIKELY_NOISE: 2 };

export function sortItems(items: TriageItem[]) {
  return [...items].sort(
    (a, b) => RANK[a.reachability] - RANK[b.reachability] || SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity),
  );
}

const key = (i: TriageItem) => `${i.package}@${i.version}:${i.advisoryId}`;
const FILTERS = ["ALL", "REACHABLE", "DEV_ONLY", "LIKELY_NOISE"] as const;

export function Findings({ items }: { items: TriageItem[] }) {
  const sorted = sortItems(items);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("ALL");
  // The top finding starts open so code evidence is visible immediately.
  const [open, setOpen] = useState<Set<string>>(() => new Set(sorted.slice(0, 1).map(key)));
  if (!items.length)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <ShieldCheck className="size-8 text-ok" />
        <p className="text-sm">OSV.dev reports no known advisories for the analyzed package versions.</p>
      </div>
    );
  const shown = sorted.filter((i) => filter === "ALL" || i.reachability === filter);
  const toggle = (k: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(k)) next.add(k);
      return next;
    });
  return (
    <>
      <div className="flex flex-wrap gap-1 border-b px-2 py-1" role="group" aria-label="Filter findings">
        {FILTERS.map((f) => (
          <button key={f} data-pill aria-pressed={filter === f} onClick={() => setFilter(f)} className={`relative cursor-pointer px-2.5 py-1 text-xs ${filter === f ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            {filter === f && <motion.span layoutId="filter-pill" transition={SPRING} className="absolute inset-0 border bg-muted" />}
            <span className="relative">
              {f === "ALL" ? "All" : REACH[f].label} <span className="tabular font-mono text-faint">{f === "ALL" ? items.length : items.filter((i) => i.reachability === f).length}</span>
            </span>
          </button>
        ))}
      </div>
      <motion.ul layoutScroll className="min-h-0 flex-1 overflow-y-auto">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((i) => <Row key={key(i)} item={i} open={open.has(key(i))} onToggle={() => toggle(key(i))} />)}
        </AnimatePresence>
        {!shown.length && <li className="p-4 text-sm text-muted-foreground">No findings in this group.</li>}
      </motion.ul>
    </>
  );
}
