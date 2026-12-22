"use client";

import { Check, Copy, Download, Loader2, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { Findings, sortItems, useCopy } from "@/components/findings";
import { Metrics } from "@/components/metrics";
import { Rise } from "@/components/motion";
import { Timeline, type StageState } from "@/components/timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { allFixCommands, toMarkdown } from "@/lib/report";
import type { StreamEvent, TriageResult } from "@/lib/types";

const PRESETS = [
  { repo: "shadcn-ui/taxonomy", note: "High Risk" },
  { repo: "sahat/hackathon-starter", note: "Noise Filtered" },
  { repo: "ai/nanoid", note: "Clean" },
];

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
  const tabClass = (on: boolean) =>
    `cursor-pointer border-b-2 px-1 pb-2 text-sm ${on ? "border-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      <Rise>
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5" />
          <span className="text-sm font-medium">DepShield</span>
        </div>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight">Find the advisories your code can actually reach.</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Resolves exact npm versions, checks them against OSV.dev, searches the source for imports, then triages each finding.
        </p>
      </Rise>

      <Rise delay={0.08} className="rounded-lg border bg-card p-4">
        <div className="flex gap-5 border-b" role="tablist">
          <button role="tab" aria-selected={tab === "repo"} className={tabClass(tab === "repo")} onClick={() => setTab("repo")}>Repository URL</button>
          <button role="tab" aria-selected={tab === "lockfile"} className={tabClass(tab === "lockfile")} onClick={() => setTab("lockfile")}>Paste package-lock.json</button>
        </div>
        {tab === "repo" ? (
          <>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                analyze({ repoUrl: url });
              }}
            >
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/owner/repo" aria-label="GitHub repository URL" className="h-10 font-mono" />
              <Button type="submit" className="h-10 cursor-pointer" disabled={running || !url.trim()}>
                {running && <Loader2 className="animate-spin" />}
                Analyze
              </Button>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Button
                  key={p.repo}
                  variant="outline"
                  size="sm"
                  disabled={running}
                  className="cursor-pointer"
                  onClick={() => {
                    const full = `https://github.com/${p.repo}`;
                    setUrl(full);
                    analyze({ repoUrl: full });
                  }}
                >
                  <span className="font-mono text-xs">{p.repo}</span>
                  <span className="text-muted-foreground">{p.note}</span>
                </Button>
              ))}
            </div>
          </>
        ) : (
          <form
            className="mt-4 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              analyze({ lockfile });
            }}
          >
            <Textarea value={lockfile} onChange={(e) => setLockfile(e.target.value)} placeholder='{ "lockfileVersion": 3, "packages": { ... } }' aria-label="package-lock.json contents" className="field-sizing-fixed h-40 font-mono text-xs" />
            <p className="text-xs text-muted-foreground">Without source files, reachability cannot be verified. Production dependencies are assumed reachable.</p>
            <Button type="submit" className="cursor-pointer" disabled={running || !lockfile.trim()}>
              {running && <Loader2 className="animate-spin" />}
              Analyze lockfile
            </Button>
          </form>
        )}
      </Rise>

      {run > 0 && <Timeline key={run} stages={stages} />}
      {error && <p role="alert" className="rounded-lg border border-red-900 bg-card p-4 text-sm text-red-400">{error}</p>}

      {result && (
        <section key={`r${run}`} className="space-y-4">
          <Metrics result={result} />
          <Rise delay={0.2} className="flex flex-wrap items-center justify-between gap-3">
            <p className="tabular font-mono text-xs text-muted-foreground">
              {result.source} · {result.sha.slice(0, 7)} · {result.provider}
              {result.cached && " · cached"}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="cursor-pointer" disabled={!commands.length} onClick={() => copy(commands.join("\n"))}>
                {copyState === "copied" ? <Check /> : <Copy />}
                {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy All Fix Commands"}
              </Button>
              <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => download(result)}>
                <Download />
                Download Report (.md)
              </Button>
            </div>
          </Rise>
          {result.provider === "heuristic" && (
            <p className="rounded-lg border border-amber-900 bg-card p-3 text-sm text-amber-300">
              No AI provider answered, so these verdicts are rule-based. Set GEMINI_API_KEY or GROQ_API_KEY in .env.local.
            </p>
          )}
          <Rise delay={0.28}>
            <Findings items={result.triageItems} />
          </Rise>
        </section>
      )}
    </main>
  );
}
