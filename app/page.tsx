"use client";

import { MotionConfig, motion } from "framer-motion";
import { Check, Copy, Crosshair, Download, Loader2, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { Findings, sortItems, useCopy } from "@/components/findings";
import { Metrics } from "@/components/metrics";
import { Magnetic, Rise, SPRING } from "@/components/motion";
import { Panel } from "@/components/panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { Timeline, type StageState } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { allFixCommands, toMarkdown } from "@/lib/report";
import type { StreamEvent, TriageResult } from "@/lib/types";

const PRESETS = [
  { repo: "shadcn-ui/taxonomy", note: "High Risk", dot: "bg-(--signal)" },
  { repo: "sahat/hackathon-starter", note: "Noise Filtered", dot: "bg-(--amber)" },
  { repo: "ai/nanoid", note: "Clean", dot: "bg-(--emerald)" },
];

const TABS = [
  ["repo", "Repository URL"],
  ["lockfile", "Paste package-lock.json"],
] as const;

export default function Home() {
  const [tab, setTab] = useState<"repo" | "lockfile">("repo");
  const [url, setUrl] = useState("");
  const [lockfile, setLockfile] = useState("");
  const [stages, setStages] = useState<StageState[]>([]);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const { state: copyState, copy } = useCopy();

  async function analyze(body: { repoUrl: string } | { lockfile: string }) {
    controller.current?.abort();
    const abort = (controller.current = new AbortController());
    setRun((n) => n + 1);
    setStages([]);
    setResult(null);
    setError(null);
    setRunning(true);

    const handle = (e: StreamEvent) => {
      if (e.type === "result") setResult(e.result);
      else if (e.type === "error") setError(e.message);
      else
        setStages((prev) => [
          ...prev.filter((s) => s.id !== e.stage),
          { id: e.stage, status: e.status, detail: e.detail, ms: e.ms, startedAt: performance.now() },
        ]);
    };

    try {
      const res = await fetch("/api/analyze", { method: "POST", body: JSON.stringify(body), signal: abort.signal });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? `Request failed (${res.status})`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line) as StreamEvent;
          finished ||= event.type !== "stage";
          if (!abort.signal.aborted) handle(event);
        }
      }
      if (!finished) throw new Error("The analysis stream ended early.");
    } catch (e) {
      if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      if (controller.current === abort) setRunning(false);
    }
  }

  function download(r: TriageResult) {
    const blob = new Blob([toMarkdown(r, sortItems(r.triageItems))], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `depshield-${r.sha.slice(0, 7)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const commands = result ? allFixCommands(result.triageItems) : [];

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 px-4 pb-3 lg:h-dvh lg:overflow-hidden lg:pb-2.5">
        <header className="flex shrink-0 items-center gap-3 border-b py-3.5 lg:py-2.5 short:py-1.5">
          <ShieldCheck className="size-5 text-danger" />
          <span className="text-sm font-semibold tracking-[0.2em] uppercase">DepShield</span>
          <span className="eyebrow hidden border-l pl-3 sm:inline">Dependency Security Console</span>
          <span className="eyebrow ml-auto hidden items-center gap-2 md:flex">
            <span className={`size-1.5 ${running ? "animate-pulse bg-(--signal)" : "bg-(--emerald)"}`} />
            {running ? "Scan in progress" : "Ready"} · npm / OSV.dev
          </span>
          <div className="ml-auto md:ml-0"><ThemeToggle /></div>
        </header>

        <main className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 short:gap-2">
          <div className="grid shrink-0 gap-3 py-1.5 lg:grid-cols-12 lg:py-0 short:gap-2">
            <Rise className="hidden flex-col justify-center lg:col-span-4 lg:flex">
              <h1 className="text-[1.7rem] leading-8 font-semibold tracking-tight">
                Find the advisories your code can <span className="text-danger">actually reach.</span>
              </h1>
              <p className="mt-1.5 text-xs text-muted-foreground">Exact versions, checked against OSV.dev, traced to imports, then analyzed.</p>
            </Rise>
            <Rise delay={0.06} className="min-w-0 lg:col-span-8">
              <Panel
                id="01"
                title="Scan target"
                className="h-full"
                aside={
                  <div className="flex flex-wrap" role="tablist">
                    {TABS.map(([id, label]) => (
                      <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`relative cursor-pointer px-3 py-1 text-xs ${tab === id ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                        {tab === id && <motion.span layoutId="input-pill" transition={SPRING} className="absolute inset-0 border border-(--signal)/50 bg-(--signal)/10" />}
                        <span className="relative">{label}</span>
                      </button>
                    ))}
                  </div>
                }
              >
                <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="p-3 short:p-2">
                  {tab === "repo" ? (
                    <>
                      <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          analyze({ repoUrl: url });
                        }}
                      >
                        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/owner/repo" aria-label="GitHub repository URL" className="h-9 bg-well font-mono" />
                        <Magnetic>
                          <Button type="submit" className="h-9 cursor-pointer px-5" disabled={running || !url.trim()}>
                            {running ? <Loader2 className="animate-spin" /> : <Crosshair />}
                            Analyze
                          </Button>
                        </Magnetic>
                      </form>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="eyebrow mr-1">Presets</span>
                        {PRESETS.map((preset) => (
                          <Button
                            key={preset.repo}
                            variant="outline"
                            size="sm"
                            disabled={running}
                            className="h-auto min-h-7 cursor-pointer flex-wrap"
                            onClick={() => {
                              const full = `https://github.com/${preset.repo}`;
                              setUrl(full);
                              analyze({ repoUrl: full });
                            }}
                          >
                            <span className={`size-1.5 ${preset.dot}`} />
                            <span className="text-xs">{preset.note}</span>
                            <span className="font-mono text-xs text-muted-foreground">{preset.repo}</span>
                          </Button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <form
                      className="space-y-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        analyze({ lockfile });
                      }}
                    >
                      <Textarea value={lockfile} onChange={(e) => setLockfile(e.target.value)} placeholder='{ "lockfileVersion": 3, "packages": { ... } }' aria-label="package-lock.json contents" className="field-sizing-fixed h-14 min-h-14 bg-well font-mono text-xs" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">Without source files, reachability cannot be verified. Production dependencies are assumed reachable.</p>
                        <Magnetic>
                          <Button type="submit" className="cursor-pointer" disabled={running || !lockfile.trim()}>
                            {running ? <Loader2 className="animate-spin" /> : <Crosshair />}
                            Analyze lockfile
                          </Button>
                        </Magnetic>
                      </div>
                    </form>
                  )}
                </motion.div>
              </Panel>
            </Rise>
          </div>

          <Rise delay={0.12} className="shrink-0">
            <Timeline key={run} stages={stages} />
          </Rise>

          <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] short:gap-2">
            <Rise delay={0.18} className="flex min-w-0 flex-col gap-3 lg:col-span-5 lg:min-h-0 lg:overflow-x-hidden lg:overflow-y-auto short:gap-2">
              <Metrics key={`m${run}`} result={result} />
            </Rise>
            <Rise delay={0.24} className="flex min-w-0 flex-col lg:col-span-7 lg:min-h-0">
              <Panel
                id="06"
                title="Findings + evidence"
                className="min-h-64 flex-1 lg:min-h-0"
                aside={
                  <div className="flex flex-wrap gap-2">
                    <Magnetic>
                      <Button variant="outline" size="sm" className="cursor-pointer" disabled={!commands.length} onClick={() => copy(commands.join("\n"))}>
                        {copyState === "copied" ? <Check /> : <Copy />}
                        {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy All Fix Commands"}
                      </Button>
                    </Magnetic>
                    <Magnetic>
                      <Button variant="outline" size="sm" className="cursor-pointer" disabled={!result} onClick={() => result && download(result)}>
                        <Download />
                        Download Report (.md)
                      </Button>
                    </Magnetic>
                  </div>
                }
              >
                {result && (
                  <p className="tabular border-b px-3 py-1 font-mono text-[11px] break-words text-faint">
                    {result.source} · {result.sha.slice(0, 7)} · {result.provider}
                    {result.cached && " · cached"}
                  </p>
                )}
                {result?.provider === "heuristic" && (
                  <p className="border-b px-3 py-1.5 text-xs text-warn">
                    No analysis model answered, so these verdicts are rule-based. Set GEMINI_API_KEY or GROQ_API_KEY in .env.local.
                  </p>
                )}
                {error && <p role="alert" className="selectable border-b border-(--signal)/50 bg-(--signal)/10 px-3 py-2 text-sm text-danger">{error}</p>}
                {result ? (
                  <Findings key={`f${run}`} items={result.triageItems} />
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-8 text-center short:p-4">
                    <Crosshair className={`size-8 ${running ? "animate-pulse text-danger" : "text-faint"}`} />
                    <p className="eyebrow">{running ? "Acquiring target" : error ? "Scan aborted" : "No target locked"}</p>
                    <p className="max-w-xs text-sm text-muted-foreground">
                      {running ? "Findings appear here when analysis completes." : "Pick a preset or enter a repository to see findings and code evidence."}
                    </p>
                  </div>
                )}
              </Panel>
            </Rise>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
