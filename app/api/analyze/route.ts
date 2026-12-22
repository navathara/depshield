import { createHash } from "node:crypto";
import { fetchTree, loadManifest, openRepo } from "@/lib/server/github";
import { parsePackageLock, type ParsedDep } from "@/lib/server/lockfile";
import { ADVISORY_CAP, fetchAdvisories, queryOsv } from "@/lib/server/osv";
import { scanRepo } from "@/lib/server/scan";
import { triage } from "@/lib/server/triage";
import type { Snippet, StageId, StreamEvent, TriageResult } from "@/lib/types";


export const maxDuration = 60;

const g = globalThis as unknown as { depshieldCache?: Map<string, TriageResult> };
const cache = (g.depshieldCache ??= new Map<string, TriageResult>());

async function run(body: { repoUrl?: string; lockfile?: string }, send: (e: StreamEvent) => void) {
  let current: StageId = "input";
  let started = Date.now();
  const start = (stage: StageId) => {
    current = stage;
    started = Date.now();
    send({ type: "stage", stage, status: "start" });
  };
  const done = (detail: string) => send({ type: "stage", stage: current, status: "done", detail, ms: Date.now() - started });

  try {
    start("input");
    const pasted = typeof body.lockfile === "string";
    if (!pasted && !body.repoUrl?.trim()) throw new Error("Enter a repository URL or paste a lockfile.");
    let key: string;
    let source: string;
    let sha: string;
    let repoRef: Awaited<ReturnType<typeof openRepo>> | null = null;
    let pastedDeps: ParsedDep[] = [];
    if (pasted) {
      pastedDeps = parsePackageLock(body.lockfile!);
      sha = createHash("sha256").update(body.lockfile!).digest("hex");
      key = `lockfile:${sha}`;
      source = "pasted package-lock.json";
      done("Lockfile parsed");
    } else {
      repoRef = await openRepo(body.repoUrl!);
      sha = repoRef.sha;
      source = `${repoRef.owner}/${repoRef.repo}`;
      key = `${source}@${sha}`;
      done(`${source} @ ${sha.slice(0, 7)}`);
    }

    const hit = cache.get(key);
    if (hit) {
      for (const stage of ["github", "osv", "scan", "triage"] as StageId[]) {
        start(stage);
        done("Served from cache");
      }
      send({ type: "result", result: { ...hit, cached: true } });
      return;
    }

    start("github");
    const tree = repoRef ? await fetchTree(repoRef) : null;
    const manifest = tree ? await loadManifest(tree) : { deps: pastedDeps, manager: "npm" as const, source: "package-lock.json" };
    done(tree ? `${manifest.source}, ${tree.tree.length} tree entries` : "Skipped for pasted lockfile");

    start("osv");
    const hits = await queryOsv(manifest.deps);
    const advisories = await fetchAdvisories(hits);
    done(
      `${manifest.deps.length} packages, ${hits.length} advisories${hits.length > ADVISORY_CAP ? `, top ${ADVISORY_CAP} detailed` : ""}`,
    );

    start("scan");
    let usages = new Map<string, Snippet[]>();
    let scanNote = "No source available for pasted lockfile";
    if (tree) {
      const names = [...new Set(advisories.map((a) => a.pkg))];
      if (names.length) {
        const scan = await scanRepo(tree, names);
        usages = scan.usages;
        const imported = [...usages.values()].filter((u) => u.length).length;
        scanNote = `${scan.scanned} files, ${imported}/${names.length} vulnerable packages imported`;
        if (scan.skipped || tree.truncated) scanNote += " (partial: file limit)";
        if (scan.failed) scanNote += `, ${scan.failed} downloads failed`;
      } else scanNote = "Nothing vulnerable to search for";
    }
    done(scanNote);

    start("triage");
    const t = await triage(advisories, usages, manifest.manager, !!tree);
    done(t.note);

    const result: TriageResult = {
      overallRiskScore: t.overallRiskScore,
      triageItems: t.triageItems,
      totalDeps: manifest.deps.length,
      totalAdvisories: hits.length,
      provider: t.provider,
      source: tree ? `${source} · ${manifest.source}` : source,
      sha,
      cached: false,
    };
    // Rule-based results are not cached, so adding an API key takes effect on the next run.
    if (t.provider !== "heuristic") {
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(key, result);
    }
    send({ type: "result", result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Analysis failed";
    send({ type: "stage", stage: current, status: "error", detail: message, ms: Date.now() - started });
    send({ type: "error", message });
  }
}

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 8_000_000) return Response.json({ error: "Lockfile too large (8 MB max)." }, { status: 413 });
  let body: { repoUrl?: string; lockfile?: string };
  try {
    body = JSON.parse(text) ?? {};
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      await run(body, (e) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false;
        }
      });
      if (open) controller.close();
    },
    cancel() {},
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
