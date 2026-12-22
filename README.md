# DepShield

Dependency reachability and vulnerability triage for public npm repositories.

## Run

```sh
npm install
npm run dev
```

Set these in `.env.local`, then restart:

| Variable | Purpose |
| --- | --- |
| `GITHUB_TOKEN` | GitHub REST API access (without it, the anonymous limit is 60 requests per hour) |
| `GEMINI_API_KEY` | Primary triage model |
| `GEMINI_MODEL` | Optional, defaults to `gemini-3.5-flash-lite` |
| `GROQ_API_KEY` | Fallback triage (`openai/gpt-oss-120b`) |

If neither model answers, verdicts are rule-based and the UI says so.

## Limits

- Reachability means "a source file imports the package". There is no call-graph analysis, so
  the import may sit in unused code, and a transitive package reached through a parent shows as noise.
- Only 25 advisories are fetched and triaged, direct and production dependencies first.
- Up to 300 source files are scanned.
- Lockfiles: `package-lock.json` and `pnpm-lock.yaml`. Without either, `package.json` ranges are
  resolved against the npm registry (direct dependencies only). `yarn.lock` is not parsed.
- Fix commands are generated from OSV data, not by the model. Review major-version upgrades and overrides.
- The cache is in memory and clears on restart.
