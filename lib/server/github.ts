import semver from "semver";
import { parsePackageLock, parsePnpmLock, type ParsedDep } from "./lockfile";
import { envKey, mapLimit } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */

export function parseRepoUrl(input: string): { owner: string; repo: string } {
  const m = input
    .trim()
    .match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:\/.*)?$/);
  if (!m || m[1].includes(".")) throw new Error("Enter a GitHub repository URL such as https://github.com/owner/repo");
  return { owner: m[1], repo: m[2] };
}

async function gh(path: string, accept = "application/vnd.github+json"): Promise<Response> {
  const token = envKey("GITHUB_TOKEN");
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: accept,
      "User-Agent": "DepShield",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (res.ok) return res;
  if (res.status === 404) throw new Error("Repository not found, or it is private.");
  if (res.status === 401) throw new Error("GitHub rejected GITHUB_TOKEN. Check the value in .env.local.");
  if (res.status === 403 || res.status === 429)
    throw new Error("GitHub API rate limit reached. Set GITHUB_TOKEN in .env.local and restart the server.");
  throw new Error(`GitHub API error ${res.status}`);
}

export interface Repo {
  owner: string;
  repo: string;
  sha: string;
  tree: { path: string; type: string; size?: number }[];
  truncated: boolean;
}

export async function openRepo(url: string): Promise<{ owner: string; repo: string; sha: string }> {
  const { owner, repo } = parseRepoUrl(url);
  const meta = await (await gh(`/repos/${owner}/${repo}`)).json();
  const commit = await (await gh(`/repos/${owner}/${repo}/commits/${encodeURIComponent(meta.default_branch)}`)).json();
  return { owner, repo, sha: commit.sha };
}

export async function fetchTree(r: { owner: string; repo: string; sha: string }): Promise<Repo> {
  const data = await (await gh(`/repos/${r.owner}/${r.repo}/git/trees/${r.sha}?recursive=1`)).json();
  return { ...r, tree: data.tree ?? [], truncated: !!data.truncated };
}

/**
 * With a token, files come from the REST contents API. Without one, the 60 req/hour
 * anonymous limit cannot cover a source scan, so fall back to the raw file host.
 */
export async function fetchFile(r: Repo, path: string): Promise<string> {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  if (envKey("GITHUB_TOKEN")) {
    return (await gh(`/repos/${r.owner}/${r.repo}/contents/${encoded}?ref=${r.sha}`, "application/vnd.github.raw+json")).text();
  }
  const res = await fetch(`https://raw.githubusercontent.com/${r.owner}/${r.repo}/${r.sha}/${encoded}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Could not download ${path} (${res.status})`);
  return res.text();
}

export interface Manifest {
  deps: ParsedDep[];
  manager: "npm" | "pnpm" | "yarn";
  source: string;
}

async function resolveFromRegistry(pkg: any): Promise<ParsedDep[]> {
  const entries = [
    ...Object.entries<string>(pkg.dependencies ?? {}).map(([n, r]) => ({ name: n, range: r, dev: false })),
    ...Object.entries<string>(pkg.devDependencies ?? {}).map(([n, r]) => ({ name: n, range: r, dev: true })),
  ].slice(0, 200);
  const resolved = await mapLimit(entries, 8, async (e) => {
    if (!semver.validRange(e.range)) return null;
    try {
      const res = await fetch(`https://registry.npmjs.org/${e.name.replace("/", "%2F")}`, {
        headers: { Accept: "application/vnd.npm.install-v1+json" },
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) return null;
      const doc: any = await res.json();
      const latest = doc["dist-tags"]?.latest;
      const version =
        latest && semver.satisfies(latest, e.range) ? latest : semver.maxSatisfying(Object.keys(doc.versions), e.range);
      return version ? { name: e.name, version, dev: e.dev, direct: true } : null;
    } catch {
      return null;
    }
  });
  return resolved.filter((d): d is ParsedDep => d !== null);
}

export async function loadManifest(r: Repo): Promise<Manifest> {
  const has = (p: string) => r.tree.some((t) => t.type === "blob" && t.path === p);
  if (!has("package.json")) throw new Error("No package.json at the repository root. DepShield analyzes npm projects.");
  const pkg = JSON.parse(await fetchFile(r, "package.json"));
  const manager = has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : "npm";

  if (has("package-lock.json")) {
    return { deps: parsePackageLock(await fetchFile(r, "package-lock.json")), manager: "npm", source: "package-lock.json" };
  }
  if (has("pnpm-lock.yaml")) {
    return { deps: parsePnpmLock(await fetchFile(r, "pnpm-lock.yaml")), manager, source: "pnpm-lock.yaml" };
  }
  return {
    deps: await resolveFromRegistry(pkg),
    manager,
    source: "package.json ranges (no lockfile: direct dependencies only, newest matching version)",
  };
}
