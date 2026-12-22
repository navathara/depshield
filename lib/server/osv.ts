import semver from "semver";
import type { Advisory, Severity } from "../types";
import type { ParsedDep } from "./lockfile";
import { mapLimit } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */

export const ADVISORY_CAP = 25;

export interface Hit { id: string; dep: ParsedDep }

export async function queryOsv(deps: ParsedDep[]): Promise<Hit[]> {
  const hits: Hit[] = [];
  for (let i = 0; i < deps.length; i += 500) {
    const chunk = deps.slice(i, i + 500);
    const res = await fetch("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        queries: chunk.map((d) => ({ package: { ecosystem: "npm", name: d.name }, version: d.version })),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`OSV batch query failed (${res.status})`);
    const data: any = await res.json();
    data.results.forEach((r: any, j: number) => {
      for (const v of r.vulns ?? []) hits.push({ id: v.id, dep: chunk[j] });
    });
  }
  // Direct and production dependencies first, so the detail cap keeps what matters.
  const rank = (h: Hit) => (h.dep.direct ? 0 : 2) + (h.dep.dev ? 1 : 0);
  return hits.sort((a, b) => rank(a) - rank(b));
}

function severityOf(v: any): Severity {
  const s = String(v.database_specific?.severity ?? "").toUpperCase();
  if (s === "MODERATE") return "MEDIUM";
  return s === "CRITICAL" || s === "HIGH" || s === "MEDIUM" || s === "LOW" ? s : "UNKNOWN";
}

function fixedFor(v: any, dep: ParsedDep): string | null {
  const fixes: string[] = [];
  for (const a of v.affected ?? []) {
    if (a.package?.name !== dep.name) continue;
    for (const range of a.ranges ?? [])
      for (const e of range.events ?? []) if (e.fixed && semver.valid(e.fixed)) fixes.push(e.fixed);
  }
  if (!semver.valid(dep.version)) return null;
  return fixes.filter((f) => semver.gt(f, dep.version)).sort(semver.compare)[0] ?? null;
}

export async function fetchAdvisories(hits: Hit[]): Promise<(Advisory & { direct: boolean })[]> {
  const out = await mapLimit(hits.slice(0, ADVISORY_CAP), 8, async ({ id, dep }) => {
    const res = await fetch(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`OSV advisory ${id} failed (${res.status})`);
    const v: any = await res.json();
    return {
      id,
      aliases: v.aliases ?? [],
      summary: String(v.summary ?? v.details ?? "").slice(0, 400),
      severity: severityOf(v),
      fixedVersion: fixedFor(v, dep),
      pkg: dep.name,
      version: dep.version,
      dev: dep.dev,
      direct: dep.direct,
    };
  });
  return out;
}
