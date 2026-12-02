---
name: lgtm-control
description: Verification and control skill for the lgtm repo (the daily PR review puzzle). Use it to prove a change works before calling it done, to reproduce a vague report, to find how a page, API route or puzzle is reached, or before any commit. Triggers on "check as we go", "does it work", "verify", "run it", "reproduce this", "feature map", "what surfaces exist", "is today's puzzle ready", "before commit", and after building or changing any page, game rule, leaderboard route, puzzle, proof runner or dev command. Pairs a local dev CLI (npm run lgtm-dev -- <command>) that gathers evidence with a feature map that records every surface, how to reach it, and how to verify it.
---

# lgtm control

Two parts, used together:

1. **`npm run lgtm-dev -- <command>`**, a local dev CLI in `tools/dev/`. Keep the `--`: without it npm eats flags like `--url` and `--check`. Run it instead of writing one-off scripts or curl lines, so evidence is the same across sessions. When it cannot check something you need, extend it (with a test) rather than working around it.
2. **The feature map**, [references/feature-map.md](references/feature-map.md). Every surface: how a player or agent reaches it, what it does, where the code is, its status, and the command that verifies it. Read its "Before you test" section and the row before touching a surface. Update the row in the same change.

## The loop

1. Find the row in the feature map. If the surface is new, add the row first with status `building`. Flip a `planned` row to `building` when you start it.
2. Build test first (`/tdd`).
3. Run `npm run lgtm-dev -- check`. Nothing ships while it is red.
4. Run the command in the row's Verify column. Paste its table into your reply and the PR's "QA / proof" section, not a claim.
5. Flip the row to `built`, fix its Code and Verify cells, then `npm run lgtm-dev -- featuremap --check`.
6. Commit only when the user asks.

## Commands

| Command | Evidence it gives |
|---|---|
| `check [--build]` | lint, types, tests, puzzle checks and the feature map check in parallel, one pass or fail table plus the tail of each failure. Exit 1 on any failure |
| `featuremap [--check]` | rows by status, and built rows whose code paths are missing. `--check` exits 1 on drift |
| `env` | node, npm, the UTC case day against the local date, which env keys are set (names only), who holds port 3000, the local db, puzzles in the db for the next 7 days |
| `puzzle [date] [--no-proof]` | one puzzle: answer line and the culprit's code, leads, shape checks, a fresh proof run (fails on the PR, passes on the fix) |
| `serve [--keep]` | `next dev` from source on a free port with its own scratch database: url, pid, database, log. Stops unless `--keep` |
| `pages [--url <u>]` | every page and the stats API: status code and the text it should show for today's puzzles |
| `round [--url <u>] [--solvers <n>]` | one daily case over the leaderboard API, plus the cheater calls (resend, yesterday, bad token), each with want and got |

`pages` and `round` without `--url` start and stop their own scratch server. `.claude/skills/lgtm-control/scripts/lgtm-dev` runs the CLI from any folder.

## Triage with PostHog

Deployed server logs go to PostHog Logs (service `lgtm`, OTLP through `@vercel/otel`, flushed per line with `waitUntil`). Player events are in PostHog too. The PostHog MCP is set up per person at local scope, not in the repo: `claude mcp add --transport http posthog https://mcp.posthog.com/mcp -s local`, then `/mcp` to sign in. Without it, use the PostHog web app.

1. Learn the schema: list log attributes and the values of `service.name`.
2. Count first, so the query is a sane size: errors and warnings for `service.name = lgtm` over the window.
3. Query, then find the line in code. Every log message is a fixed string, so grep it.

| Message | Level | Where |
|---|---|---|
| `case opened`, `result recorded`, `stats read` | info, debug | `src/app/api/cases/` |
| `open rejected`, `result rejected` | warn | `src/app/api/cases/` (status and error attributes say why) |
| `account created`, `logged in`, `progress synced` | info, debug | `src/app/api/account/` |
| `sign up rejected`, `log in rejected` | warn | `src/app/api/account/` (status attribute says why, never the password) |
| `drafting puzzle`, `draft rejected`, `puzzle proven` | info, warn | `scripts/make-puzzle/` |
| `daily puzzle failed`, `regenerate failed`, `make-puzzle failed` | error | daily job, dev regenerate, CLI |
| `proof ran in sandbox` | info | `scripts/proof/sandbox.ts`: sandbox name, snapshot, exitCode, ms, and the last 2 KB of the test output |
| `sandbox cleanup failed` | warn | `scripts/proof/sandbox.ts`: the sandbox name, so it can be deleted by hand |
| `daily cases job finished` | info | `src/app/api/jobs/daily-cases/route.ts`: schedule, executionId, days made and failed |

Local dev sends nothing: there is no `NEXT_PUBLIC_POSTHOG_KEY` locally. To see the OTLP payload, build with `NEXT_PUBLIC_POSTHOG_HOST` pointed at a local receiver.

## Gotchas

- **Never assume `localhost:3000` is lgtm.** Another app often holds it. Use the scratch server, or check `env` first.
- **The case day is UTC.** No puzzle row for the UTC date means `/case` shows "Today's case did not arrive." That is the no case page working, not a bug. `env` shows the gap, and `npm run dev` fills it.
- **The scratch server builds into `.next/lgtm-dev`** (`LGTM_DIST_DIR`), so it never breaks a `next dev` the user runs. Keep `.next/lgtm-dev/types/**/*.ts` in tsconfig's include, or Next rewrites tsconfig.json.
- **Player state is one localStorage key, `lgtm:save`.** `pages` sees only server html. Clicks, modals and a played game need a browser (the `play` row is still `planned`, so use `/visual-qa` or the Chrome tools until then).

## Feature map rules

- One row per surface a player or agent can reach. Columns: Feature, Reach, Does, Code, Status, Verify.
- Reach is literal: the route, the button text a player clicks, or the exact command.
- Code cells hold backticked repo paths. `featuremap --check` fails when a built or building row points at a missing path. A planned row names where the code will live.
- Status is one of `planned`, `building`, `built`, `cut`.
- Verify names an `lgtm-dev` command or one `npm test <file>`. If neither can verify the row, add a command to the tool first.
- No pipe characters inside a cell. Write "or" instead.
- Area quirks go in that section's Gotchas list, not in a cell.
