export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";
export type Reachability = "REACHABLE" | "DEV_ONLY" | "LIKELY_NOISE";

export interface Dep { name: string; version: string; dev: boolean }

export interface Advisory {
  id: string;
  aliases: string[];
  summary: string;
  severity: Severity;
  fixedVersion: string | null;
  pkg: string;
  version: string;
  dev: boolean;
}

export interface Snippet { file: string; line: number; code: string }

export interface TriageItem {
  package: string;
  version: string;
  advisoryId: string;
  severity: Severity;
  reachability: Reachability;
  evidence: string;
  fixCommand: string;
  breakingChangeRisk: "LOW" | "MEDIUM" | "HIGH";
  rationale: string;
  snippet?: Snippet | null;
}

export interface TriageResult {
  overallRiskScore: number;
  triageItems: TriageItem[];
  totalDeps: number;
  totalAdvisories: number;
  provider: string;
  source: string;
  sha: string;
  cached: boolean;
}

export type StageId = "input" | "github" | "osv" | "scan" | "triage";

export type StreamEvent =
  | { type: "stage"; stage: StageId; status: "start" | "done" | "error"; detail?: string; ms?: number }
  | { type: "result"; result: TriageResult }
  | { type: "error"; message: string };
