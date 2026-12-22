import type { TriageItem, TriageResult } from "./types";

/** One command per package, keeping the highest target version. */
export function allFixCommands(items: TriageItem[]): string[] {
  const best = new Map<string, string>();
  for (const { fixCommand: cmd } of items) {
    if (cmd.startsWith("#")) continue;
    const key = cmd.replace(/\^\d+\.\d+\.\d+(-[\w.]+)?/, "");
    const prev = best.get(key);
    if (!prev || cmd.localeCompare(prev, undefined, { numeric: true }) > 0) best.set(key, cmd);
  }
  return [...best.values()];
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ");

export function toMarkdown(r: TriageResult, items: TriageItem[]): string {
  const commands = allFixCommands(items);
  return [
    "# DepShield report",
    "",
    `- Source: ${r.source}`,
    `- Revision: ${r.sha}`,
    `- Generated: ${new Date().toISOString()}`,
    `- Analysis engine: ${r.provider}`,
    `- Risk score: ${r.overallRiskScore}/100`,
    `- Packages: ${r.totalDeps}; advisories: ${r.totalAdvisories}; reviewed: ${items.length}`,
    "",
    "## Findings",
    "",
    "| Package | Version | Advisory | Severity | Reachability |",
    "| --- | --- | --- | --- | --- |",
    ...items.map((i) => `| ${cell(i.package)} | ${i.version} | ${i.advisoryId} | ${i.severity} | ${i.reachability} |`),
    "",
    ...items.flatMap((i) => [
      `### ${i.package}@${i.version} (${i.advisoryId})`,
      "",
      i.rationale.replace(/\s+/g, " "),
      "",
      "~~~~",
      i.evidence,
      "~~~~",
      "",
      `Fix: \`${i.fixCommand}\` (breaking-change risk: ${i.breakingChangeRisk})`,
      "",
    ]),
    "## All fix commands",
    "",
    "```sh",
    ...commands,
    "```",
    "",
  ].join("\n");
}
