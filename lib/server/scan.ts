import type { Snippet } from "../types";
import { fetchFile, type Repo } from "./github";
import { mapLimit } from "./util";

const SOURCE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|mdx)$/i;
const SKIP = /(^|\/)(node_modules|dist|build|out|coverage|vendor|\.next|\.yarn)\/|\.min\.js$|\.d\.ts$/i;
export const NON_PROD =
  /(^|\/)(tests?|__tests__|e2e|cypress|scripts)\/|\.(test|spec|stories)\.[a-z]+$|(^|\/)[^/]*\.config\.[cm]?[jt]s$/i;
const MAX_FILES = 300;

export async function scanRepo(repo: Repo, packages: string[]) {
  const candidates = repo.tree.filter(
    (t) => t.type === "blob" && SOURCE.test(t.path) && !SKIP.test(t.path) && (t.size ?? 0) < 200_000,
  );
  const files = candidates.slice(0, MAX_FILES);
  let failed = 0;
  const contents = await mapLimit(files, 12, async (f) => {
    try {
      return { path: f.path, text: await fetchFile(repo, f.path) };
    } catch {
      failed++;
      return { path: f.path, text: "" };
    }
  });
  // Production files first so evidence favours code that ships.
  contents.sort((a, b) => Number(NON_PROD.test(a.path)) - Number(NON_PROD.test(b.path)) || a.path.localeCompare(b.path));

  const usages = new Map<string, Snippet[]>();
  for (const name of packages) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:\\bfrom\\s*|\\brequire\\(\\s*|\\bimport\\(\\s*|^\\s*import\\s+)["']${esc}(?:/[^"']*)?["']`);
    const found: Snippet[] = [];
    for (const { path, text } of contents) {
      if (found.length >= 3) break;
      if (!text.includes(name)) continue;
      const lines = text.split(/\r?\n/);
      const i = lines.findIndex((l) => re.test(l) && !/^\s*(\/\/|\*)/.test(l));
      if (i === -1) continue;
      const code = lines.slice(Math.max(0, i - 1), i + 3).map((l) => l.slice(0, 160)).join("\n");
      found.push({ file: path, line: i + 1, code });
    }
    usages.set(name, found);
  }
  return { usages, scanned: files.length - failed, failed, skipped: candidates.length - files.length };
}
