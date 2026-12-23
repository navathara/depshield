# DepShield

> **Find the dependency vulnerabilities your code can actually reach.**

**Live Console:** https://depshield.app

DepShield is an open-source dependency security and reachability console for npm projects. It checks your exact dependency versions against **OSV.dev**, searches your source files for active `import` and `require` calls, and uses **Google Gemini** (with a **Groq** backup) to separate real **Reachable** risks from **Likely noise**.

## Key Features
* **5-Stage Live Pipeline:** Streams real-time progress across GitHub fetching, OSV.dev advisory lookup, import scanning, and AI analysis.
* **Ground-Truth Advisories:** Checks `package-lock.json`, `pnpm-lock.yaml`, or `package.json` directly against the OSV.dev database.
* **Code-Level Evidence:** Pinpoints the exact `file:line` snippets where vulnerable packages are imported.
* **One-Click Fixes:** Copy upgrade commands in one click or download a full Markdown audit report.
* **Offline Lockfile Mode:** Paste a raw `package-lock.json` directly into the app without needing a GitHub link.

## Local Setup

Install dependencies and start the server:

```bash
npm install
npm run dev
```

Add these environment variables to `.env.local` and restart:

* `GITHUB_TOKEN`: Increases GitHub API limits beyond the 60 requests/hour anonymous cap.
* `GEMINI_API_KEY`: Primary model key for finding analysis.
* `GEMINI_MODEL`: Optional model override (defaults to `gemini-3.5-flash-lite`).
* `GROQ_API_KEY`: Backup model key (`openai/gpt-oss-120b`).

If neither AI key responds, DepShield falls back to rule-based checks and notes it in the UI.

## Current Limits
* **File-Level Detection:** Reachability checks whether a source file imports the package, without full AST call-graph tracing.
* **Scan Caps:** Reviews up to 25 advisories (prioritizing direct production dependencies) and scans up to 300 source files per run.
* **Supported Files:** Reads `package-lock.json` and `pnpm-lock.yaml`, or resolves `package.json` ranges via npm (`yarn.lock` is unsupported).
* **Deterministic Commands:** Fix commands come directly from OSV.dev patch versions; review major upgrades before applying.
* **In-Memory Cache:** Results are cached per repository and latest commit, clearing automatically on server restart.
