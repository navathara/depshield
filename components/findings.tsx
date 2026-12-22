"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, Copy } from "lucide-react";
import { useState } from "react";
import type { Reachability, Severity, Snippet, TriageItem } from "@/lib/types";
import { EASE } from "./motion";

export const SEVERITY_ORDER: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];
const SEV_COLOR: Record<Severity, string> = {
  CRITICAL: "text-red-400", HIGH: "text-orange-400", MEDIUM: "text-amber-300", LOW: "text-zinc-300", UNKNOWN: "text-zinc-500",
};
const REACH: Record<Reachability, { label: string; cls: string }> = {
  REACHABLE: { label: "Reachable", cls: "border-red-900 text-red-400" },
  DEV_ONLY: { label: "Dev only", cls: "border-amber-900 text-amber-300" },
  LIKELY_NOISE: { label: "Likely noise", cls: "border-zinc-700 text-zinc-400" },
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
    <div className="overflow-hidden rounded-md border bg-background">
      <div className="tabular border-b px-3 py-1.5 font-mono text-xs text-muted-foreground">{snippet.file}:{snippet.line}</div>
      <pre className="overflow-x-auto py-2 font-mono text-xs leading-5">
        {lines.map((l, i) => (
          <div key={i} className={`flex px-3 ${first + i === snippet.line ? "bg-zinc-800/60" : ""}`}>
            <span className="tabular w-10 shrink-0 text-zinc-600 select-none">{first + i}</span>
            <code>{highlight(l)}</code>
          </div>
        ))}
      </pre>
    </div>
  );
}

function Row({ item }: { item: TriageItem }) {
  const [open, setOpen] = useState(false);
  const { state, copy } = useCopy();
  const runnable = !item.fixCommand.startsWith("#");
  return (
    <li className="border-b last:border-b-0">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="grid w-full cursor-pointer grid-cols-[1rem_1fr_auto] items-center gap-3 px-4 py-3 text-left text-sm hover:bg-zinc-900 md:grid-cols-[1rem_2fr_2fr_6rem_8rem]"
      >
        <motion.span animate={{ rotate: open ? 90 : 0 }}><ChevronRight className="size-4 text-muted-foreground" /></motion.span>
        <span className="truncate font-medium">{item.package} <span className="tabular font-mono text-xs text-muted-foreground">{item.version}</span></span>
        <span className="tabular hidden truncate font-mono text-xs text-muted-foreground md:block">{item.advisoryId}</span>
        <span className={`hidden text-xs font-medium md:block ${SEV_COLOR[item.severity]}`}>{item.severity}</span>
        <span className={`justify-self-end rounded border px-2 py-0.5 text-xs ${REACH[item.reachability].cls}`}>{REACH[item.reachability].label}</span>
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
            <div className="space-y-3 px-4 pt-1 pb-4 md:pl-11">
              <p className="max-w-3xl text-sm text-zinc-300">{item.rationale}</p>
              <p className="text-xs text-muted-foreground">
                Severity <span className={SEV_COLOR[item.severity]}>{item.severity}</span>. Upgrade breaking-change risk: {item.breakingChangeRisk}.{" "}
                <a href={advisoryUrl(item.advisoryId)} target="_blank" rel="noreferrer" className="tabular font-mono underline underline-offset-2">{item.advisoryId}</a>
              </p>
              {item.snippet ? <Code snippet={item.snippet} /> : <p className="font-mono text-xs text-muted-foreground">{item.evidence}</p>}
              <div className="flex items-center gap-2 rounded-md border bg-background py-1.5 pr-1.5 pl-3">
                <code className="tabular flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap">{item.fixCommand}</code>
                {runnable && (
                  <button onClick={() => copy(item.fixCommand)} className="flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-xs hover:bg-zinc-800">
                    {state === "copied" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy"}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

const RANK: Record<Reachability, number> = { REACHABLE: 0, DEV_ONLY: 1, LIKELY_NOISE: 2 };

export function sortItems(items: TriageItem[]) {
  return [...items].sort(
    (a, b) => RANK[a.reachability] - RANK[b.reachability] || SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity),
  );
}

export function Findings({ items }: { items: TriageItem[] }) {
  if (!items.length)
    return <p className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">OSV.dev reports no known advisories for the analyzed package versions.</p>;
  return (
    <ul className="overflow-hidden rounded-lg border bg-card">
      {sortItems(items).map((i) => <Row key={`${i.package}@${i.version}:${i.advisoryId}`} item={i} />)}
    </ul>
  );
}
