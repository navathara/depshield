import { parse as parseYaml } from "yaml";

export interface ParsedDep { name: string; version: string; dev: boolean; direct: boolean }

/* eslint-disable @typescript-eslint/no-explicit-any */

function dedupe(deps: ParsedDep[]): ParsedDep[] {
  const map = new Map<string, ParsedDep>();
  for (const d of deps) {
    if (!/^\d+\.\d+\.\d+/.test(d.version)) continue;
    const key = `${d.name}@${d.version}`;
    const prev = map.get(key);
    if (!prev) map.set(key, { ...d });
    else {
      prev.dev &&= d.dev;
      prev.direct ||= d.direct;
    }
  }
  return [...map.values()];
}

export function parsePackageLock(text: string): ParsedDep[] {
  let lock: any;
  try {
    lock = JSON.parse(text);
  } catch {
    throw new Error("Lockfile is not valid JSON.");
  }
  const out: ParsedDep[] = [];
  if (lock?.packages) {
    const root = lock.packages[""] ?? {};
    const prod = new Set(Object.keys({ ...root.dependencies, ...root.optionalDependencies }));
    const dev = new Set(Object.keys(root.devDependencies ?? {}));
    for (const [path, meta] of Object.entries<any>(lock.packages)) {
      const at = path.lastIndexOf("node_modules/");
      if (at === -1 || !meta?.version || meta.link) continue;
      const name: string = meta.name ?? path.slice(at + "node_modules/".length);
      const topLevel = at === 0;
      out.push({ name, version: meta.version, dev: !!meta.dev, direct: topLevel && (prod.has(name) || dev.has(name)) });
    }
  } else if (lock?.dependencies) {
    const walk = (deps: any, depth: number) => {
      for (const [name, meta] of Object.entries<any>(deps)) {
        if (meta?.version) out.push({ name, version: meta.version, dev: !!meta.dev, direct: depth === 0 });
        if (meta?.dependencies) walk(meta.dependencies, depth + 1);
      }
    };
    walk(lock.dependencies, 0);
  } else {
    throw new Error("This does not look like a package-lock.json (no \"packages\" or \"dependencies\" key).");
  }
  return dedupe(out);
}

/** Splits pnpm keys: "/a/1.0.0_peer" (v5), "/a@1.0.0(peer)" (v6), "a@1.0.0" (v9). */
function splitPnpmKey(key: string): { name: string; version: string } | null {
  const k = key.replace(/^\//, "").replace(/\(.*$/, "");
  const at = k.lastIndexOf("@");
  if (at > 0 && /^\d/.test(k.slice(at + 1))) return { name: k.slice(0, at), version: k.slice(at + 1).split("_")[0] };
  const m = k.match(/^((?:@[^/]+\/)?[^/]+)\/(\d[^_]*)/);
  return m ? { name: m[1], version: m[2] } : null;
}

export function parsePnpmLock(text: string): ParsedDep[] {
  const lock: any = parseYaml(text);
  const importer = lock?.importers?.["."] ?? lock ?? {};
  const prodDirect = { ...importer.dependencies, ...importer.optionalDependencies };
  const devDirect = { ...importer.devDependencies };
  const direct = new Set([...Object.keys(prodDirect), ...Object.keys(devDirect)]);

  // v9 has no per-package "dev" flag, so walk the snapshot graph from production roots.
  let prodReach: Set<string> | null = null;
  if (lock?.snapshots) {
    prodReach = new Set();
    const snapKey = (name: string, ref: string) => (lock.snapshots[`${name}@${ref}`] ? `${name}@${ref}` : ref);
    const queue = Object.entries<any>(prodDirect).map(([n, v]) => snapKey(n, typeof v === "string" ? v : v.version));
    const seen = new Set<string>();
    while (queue.length) {
      const key = queue.pop()!;
      if (seen.has(key)) continue;
      seen.add(key);
      prodReach.add(key.replace(/\(.*$/, ""));
      const snap = lock.snapshots[key];
      for (const [n, ref] of Object.entries<any>({ ...snap?.dependencies, ...snap?.optionalDependencies })) {
        queue.push(snapKey(n, ref));
      }
    }
  }

  const out: ParsedDep[] = [];
  for (const [key, meta] of Object.entries<any>(lock?.packages ?? {})) {
    const p = splitPnpmKey(key);
    if (!p) continue;
    const dev = prodReach ? !prodReach.has(`${p.name}@${p.version}`) : meta?.dev === true;
    out.push({ ...p, dev, direct: direct.has(p.name) });
  }
  if (!out.length) throw new Error("No packages found in pnpm-lock.yaml.");
  return dedupe(out);
}
