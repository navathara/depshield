// Fix commands are built here from OSV data, never taken from model output.
const NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const VERSION = /^\d+\.\d+\.\d+(-[\w.]+)?$/;

export function fixCommand(
  a: { pkg: string; fixedVersion: string | null; dev: boolean; direct: boolean },
  manager: "npm" | "pnpm" | "yarn",
): string {
  const { pkg, fixedVersion: v } = a;
  if (!NAME.test(pkg)) return "# package name failed validation; update manually";
  if (!v || !VERSION.test(v)) return `# no patched release published for ${pkg}`;
  if (a.direct) {
    if (manager === "npm") return `npm install ${a.dev ? "-D " : ""}${pkg}@^${v}`;
    return `${manager} add ${a.dev ? "-D " : ""}${pkg}@^${v}`;
  }
  if (manager === "pnpm") return `pnpm update ${pkg} --depth Infinity`;
  if (manager === "yarn") return `yarn up -R ${pkg}`;
  return pkg.includes(".") ? `npm update ${pkg}` : `npm pkg set "overrides.${pkg}=^${v}" && npm install`;
}
