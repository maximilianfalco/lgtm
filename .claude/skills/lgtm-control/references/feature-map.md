# lgtm feature map

Every surface a player or agent can reach, how to reach it, what it does, where it lives, and how to verify it. The plan in the Obsidian note `lgtm/lgtm - Plan.md` is the product source of truth. This file is the operational index. Update the row in the same change that changes the surface, then run `npm run lgtm-dev -- featuremap --check`.

Status is one of `planned`, `building`, `built`, `cut`. Nothing else parses. Cells never hold a pipe character, since the parser splits on it.

Contents: Before you test, Pages, Play, Reveal, Top bar and modals, Leaderboard API, Accounts, Puzzles, Dev tool, Infra.

## Before you test

- **Pick the server.** `npm run lgtm-dev -- serve --keep` starts a scratch `next dev` on a free port with its own scratch database (a copy of the dev db's puzzles, no times), dropped when it stops. `pages` and `round` without `--url` start and stop their own. Never assume `http://localhost:3000`: on this machine it is often another app (`npm run lgtm-dev -- env` says who holds it).
- **Know the case day.** "Today" is the UTC date (`src/puzzle/today.ts`). In Sydney, mornings are still yesterday's case. `npm run lgtm-dev -- env` prints the UTC day and which days have a puzzle in the db for the next 7 days.
- **Know the player state.** Everything a player does lives in one localStorage key, `lgtm:save` (`src/storage/save.ts`). Clear it for a first visit (the How to play modal opens on its own then). A fresh browser profile works too.
- **Puzzles live in Postgres** (the `puzzles` table), one per UTC day. `npm run dev` makes today's and tomorrow's when missing. No row for today means `/case` shows the no case page. The JSON files in `prisma/seed/puzzles/` are only seed data.

## Pages

Server rendered pages. Each reads the puzzle store on every request (`force-dynamic`).

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Landing | `GET /` | One screen: the logo, "One PR. One bug. Find the line.", an "Open today's case" button and a preview of case #41's culprit with a "Case closed" stamp. With the `lgtm-skip-landing=1` cookie the server sends a 307 to `/case` instead | `src/app/page.tsx`, `src/ui/bits.tsx`, `src/storage/skipLanding.ts` | built | `npm run lgtm-dev -- pages` |
| Skip the landing page | "Skip this page next time?" under "Open today's case", shown to a player with a saved daily game. "Always open today's case →" or the Settings switch "Skip the home page" | "Always open" sets the `lgtm-skip-landing` cookie for a year and goes to `/case`, and later visits to `/` redirect there on the server. The ✕ ("No thanks") hides the offer for good (`skipOfferClosed` in `lgtm:save`). The Settings switch turns the cookie on or off | `src/storage/skipLanding.ts`, `src/ui/SkipOffer.tsx`, `src/ui/modals.tsx`, `src/app/page.tsx` | built | `npm test src/storage/skipLanding.test.ts`, then `curl -i -H 'Cookie: lgtm-skip-landing=1' <url>/` |
| Today's case | `GET /case`, or "Open today's case" on the landing | Renders today's UTC puzzle as a daily case, or the no case page when there is no file | `src/app/case/page.tsx`, `src/ui/CaseView.tsx` | built | `npm run lgtm-dev -- pages` |
| Regenerate today's case (dev only) | "Regenerate today's case" in the dashed "dev only" box at the bottom right of `/case`, under `next dev` only. Also `POST /api/dev/regenerate` | Drafts and proves a new puzzle for today's UTC date with OpenAI, replaces that day's row in the db with the same case number, forgets this browser's daily game and token for that day, and refreshes. Outside `next dev` the box is not rendered and the route is a 404. `devToolsOn()` is the one gate for both | `src/dev.ts`, `src/ui/DevRegenerate.tsx`, `src/app/api/dev/regenerate/route.ts`, `scripts/make-puzzle/save.ts` | built | `npm test src/app/api/dev/regenerate/route.test.ts`, then the button under `npm run lgtm-dev -- serve --keep` |
| No case today | `GET /case` or `GET /leaderboard` on a day with no puzzle in the db | "Today's case did not arrive." with "Try again" (refreshes) and "Open the archive". Keeps the streak shown | `src/ui/NoCase.tsx` | built | `npm run lgtm-dev -- pages` on a day `env` says is missing |
| Archive | `GET /archive`, or Archive in the top bar | "Case archive": past cases with the player's result and time, filters (All, Solved, Missed, Not opened) and "Search cases". "No closed cases yet." when there are no past cases. Rows are virtualized (`useWindowVirtualizer`): only about 25 rows sit in the page whatever the count, and the server renders the first screen so the html keeps real links. The page reads `summaries(today)` (5 columns, never future cases), not whole cases | `src/app/archive/page.tsx`, `src/ui/ArchiveTable.tsx` | built | `npm run lgtm-dev -- pages` |
| Archive replay | `GET /archive/:date`, or a row in the archive | Plays a past case as a replay. Today's date redirects to `/case`. A future or unknown date is a 404. Replays never post a time or touch the streak | `src/app/archive/[date]/page.tsx` | built | `npm run lgtm-dev -- pages` |
| Leaderboard page | `GET /leaderboard`, Leaderboard in the top bar, or "See leaderboard" on the reveal | "Leaderboard": "Faster than X%" plus a histogram of today's solve times per 30 seconds, "Not enough solvers yet." under 10 solvers, "Close today's case to see where you land." before playing, and an unavailable state when the API fails | `src/app/leaderboard/page.tsx`, `src/ui/Leaderboard.tsx`, `src/leaderboard/client.ts` | built | `npm run lgtm-dev -- round`, then `npm run lgtm-dev -- pages` |

Gotchas:

- With the skip cookie set, the logo and `/` both land on `/case`. Turn it off in Settings to see the landing page again.
- `pages` only reads the server html. Client state (a played game, the stats modal) needs a browser.
- Regenerating spends a paid OpenAI call and keeps any leaderboard times already sent for that day.
- The landing preview is hard wired to case #41 and falls back to the oldest puzzle.

## Play

Inside `CaseView`. Game rules are pure functions in `src/game/game.ts`.

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Closed case | `/case` before opening | "Today's case is ready." with the title, "The brief and the diff are inside.", the diff hidden, and "Open the case" (or press enter) | `src/ui/CaseView.tsx` | built | `npm run lgtm-dev -- pages` |
| Open the case | "Open the case" | Starts the local timer and, for a daily case, calls `POST /api/cases/:date/open` to start the server clock. A failed call only means no ranking | `src/ui/CaseView.tsx`, `src/game/game.ts`, `src/leaderboard/client.ts` | built | `npm test src/game/game.test.ts` |
| Accuse a line | Tap a line in the diff, pick a charge (Bug, Security, Perf, Breaks a caller), then "Accuse line N" | 3 tries. The right line solves it even with the wrong charge. A wrong line shows "Wrong suspect. Line N is clean." | `src/ui/CaseView.tsx`, `src/ui/labels.ts`, `src/game/game.ts` | built | `npm test src/game/game.test.ts` |
| Leads | "Get a lead (+10s)" while playing | Shows the puzzle's next lead. The first adds 10s, the second 20s more. "No more leads" after 2 | `src/ui/CaseView.tsx`, `src/game/game.ts` | built | `npm test src/game/game.test.ts` |
| Play layouts | Settings, Play layout: Inline or Side panel. Also the toggle above the diff on desktop | Inline puts the picker in the margin by the line. Side panel moves the brief, leads and picker into a right panel. Phones always use inline | `src/ui/CaseView.tsx`, `src/ui/modals.tsx` | built | `npm test src/storage/save.test.ts` |
| Diff view | Any open case | GitHub style diff rows with old and new line numbers and syntax colors | `src/ui/DiffView.tsx`, `src/puzzle/puzzle.ts`, `src/ui/highlight.ts` | built | `npm test src/puzzle/puzzle.test.ts` |

Gotchas:

- A tap on a line already tried does nothing.
- The answer is in the page's props, so a player could read it from the browser. The server still sets the time.

## Reveal

Shown once a case is solved or missed.

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Reveal | Solve or miss a case | The reviewer comment, "The fix" diff, "Your result" with tries and leads, and links to the leaderboard and the archive | `src/ui/Reveal.tsx` | built | `npm test src/game/game.test.ts` |
| Proof | "Proof" on the reveal (collapsed) | The test, then "FAIL on the PR" with the saved failure line and "PASS on the fix". Never shown during play. No code runs in the browser | `src/ui/Reveal.tsx` | built | `npm run lgtm-dev -- puzzle <date>` |
| Share card | "Share" on the reveal | Copies `lgtm #N (ts, difficulty)`, the try squares with the charge mark, and the time with any leads. The button says "Copied" | `src/ui/Reveal.tsx`, `src/game/game.ts` | built | `npm test src/game/game.test.ts` |
| Web analytics | Vercel dashboard > Analytics | `<Analytics />` from `@vercel/analytics/next` in the root layout sends page views from deployed sites only, no cookies. Installed with `--legacy-peer-deps`: its optional SvelteKit peer wants Vite 8, vitest pins Vite 7. A plain `npm install` and `npm ci` work from the lockfile | `src/app/layout.tsx` | built | open a deployed page, then the network tab shows `/_vercel/insights/view` |
| PostHog | PostHog project from the Vercel Marketplace (`NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`) | `instrumentation-client.ts` starts posthog-js when there is a key: pageviews plus `case_opened`, `lead_taken`, `line_accused` (hit, right_charge), `case_finished` (solved, tries, time_ms, leads_used) and `case_shared`, each with case_number, case_date, difficulty, kind and an `environment` (production or preview). No cookies (`persistence: 'localStorage'`). Calls go through `/ingest` on our domain (rewrites in `next.config.ts`). No key, so local dev sends nothing. Headless Chrome is dropped as a bot, so browser checks need a normal user agent and `navigator.webdriver` hidden | `src/analytics/`, `src/instrumentation-client.ts`, `next.config.ts`, `src/ui/CaseView.tsx`, `src/ui/Reveal.tsx` | built | `npm test src/analytics`, then the PostHog Live events view after playing a case on staging |
| SEO | `<head>` of every page, `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/llms.txt` | Each page has its own title, description, canonical and matching `og:url`. Replay pages use the case title only for past days, so today's and tomorrow's never leak. The sitemap lists the pages plus past cases. Only `VERCEL_ENV=production` is indexable: previews and staging get `noindex` and a robots.txt that blocks everything. `/llms.txt` and a `WebSite` JSON-LD block tell AI assistants what lgtm is | `src/seo.ts`, `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/manifest.ts`, `src/app/llms.txt/route.ts`, `src/app/layout.tsx` | built | `npm test src/seo.test.ts`, then `curl <prod url>/robots.txt`, `/sitemap.xml` and `/llms.txt` |
| Streaks | Flame in the top bar, Stats modal | A daily streak (days with an accusation) and a win streak (days with a solve), worked out from the saved daily games. Today unplayed breaks neither. Replays never count | `src/game/streaks.ts`, `src/storage/save.ts` | built | `npm test src/game/streaks.test.ts` |

## Top bar and modals

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Top bar | Every page but the landing | Logo, `case #N`, difficulty bars with the weekday, the daily streak, and How to play, Stats, Leaderboard, Archive, Settings, and Log in (the username once logged in) | `src/ui/TopBar.tsx` | built | `npm run lgtm-dev -- pages` |
| How to play | "How to play" in the top bar. Opens on its own on the first visit to `/case` | The rules, leads and their cost. Closing it saves `seenHowTo` | `src/ui/modals.tsx`, `src/ui/TopBar.tsx` | built | `npm test src/storage/save.test.ts` |
| Stats | "Stats" in the top bar | "Your record": daily and win streaks with their bests, cases solved, best, average and today's time, and an "Accusations needed" chart (1st, 2nd, 3rd, missed). "Kept in this browser. No account needed." | `src/ui/modals.tsx`, `src/game/record.ts` | built | `npm test src/game/record.test.ts` |
| Settings | "Settings" in the top bar | Theme (Light, Dark, System), Play layout (Inline, Side panel), Reduce motion (no stamp thud) and Skip the home page | `src/ui/modals.tsx`, `src/ui/ThemeRoot.tsx`, `src/storage/save.ts` | built | `npm test src/storage/save.test.ts` |

## Leaderboard API

Login is optional. The server signs an open token and sets the time itself. Times go to Postgres when `DATABASE_URL` is set (the local Docker db in dev, Supabase in production), else to `LGTM_DATA_DIR/times.json` (default `.data/`). The scratch server points `DATABASE_URL` at its own scratch database, so it starts with no times.

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Open case | `POST /api/cases/:date/open` | Today's UTC date only, else 400 `not today`. Returns `{ token }`, an HMAC signed `{ date, openedAt, id }` | `src/app/api/cases/[date]/open/route.ts`, `src/leaderboard/server.ts`, `src/leaderboard/token.ts` | built | `npm run lgtm-dev -- round` |
| Send result | `POST /api/cases/:date/result` with `{ token, tries, leadsUsed, status }` | Time is server now minus `openedAt` plus lead cost. 401 for a bad or 6h old token, 400 for an impossible result, 409 when that token, or the logged in player, already sent today. With a session cookie the time is stored under the player. Returns `{ timeMs, board }` | `src/app/api/cases/[date]/result/route.ts`, `src/leaderboard/server.ts`, `src/leaderboard/store.ts` | built | `npm run lgtm-dev -- round` |
| Case stats | `GET /api/cases/:date/stats`, optional `x-lgtm-token` header | `{ status: 'too-few', solvers }` under 10 solvers, else `{ status: 'ok', percentile, solvers, medianMs, firstTryRate, buckets }`. Both carry `standings`: solvers fastest first with a username or an `Anonymous <Animal>` name made from the token id. The percentile and `you: true` are only there with the player's own token | `src/app/api/cases/[date]/stats/route.ts`, `src/leaderboard/percentile.ts` | built | `npm run lgtm-dev -- round` |
| Hosted times store | `DATABASE_URL` set (Supabase transaction pooler) | `PostgresStore`: the `times` table through Prisma 7 and `@prisma/adapter-pg`, one connection per instance. `add` is `createMany` with `skipDuplicates` on the `(date, token_id)` key, so a resend is a 409. RLS is on with no policies, so Supabase's REST API cannot read or write it. Without `DATABASE_URL`, dev uses the JSON file and production refuses to start the store | `src/leaderboard/store.ts`, `src/db/client.ts`, `prisma/schema.prisma`, `prisma/migrations/20261130000000_times/migration.sql`, `prisma.config.ts` | building | `npm run lgtm-dev -- dbtest`, then `npx prisma migrate deploy` and `npm run lgtm-dev -- round --url <preview url>` on Supabase |

Gotchas:

- Without `LGTM_SECRET`, dev signs with a fixed fallback and production refuses to sign.
- The file store has no locking. It is for dev only.
- Prisma CLI commands read `DIRECT_URL` (else `DATABASE_URL`) through `prisma.config.ts`. Never run migrations over the port 6543 pooler.
- The Prisma client is generated into `src/generated/prisma` (gitignored) by `postinstall`. After a schema change, run `npx prisma generate`.
- Tests that hit the routes blank `DATABASE_URL`, so a shell with it exported never writes test times to Supabase.
- A failed result post is not retried.


## Accounts

Optional, username and password only: no email, so no password reset. A session is a random token in the `lgtm_session` cookie (HttpOnly, SameSite Lax, Secure in production, 30 days). The db keeps only its sha256. Without `DATABASE_URL`, dev keeps accounts in memory until restart.

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Sign up | "Log in" in the top bar, then "Sign up", or `POST /api/account/signup` with `{ username, password }` | Names are 3 to 20 of `a-z 0-9 _ -`, stored lowercase. Passwords are 8 to 200 chars, scrypt hashed. 201 with the cookie, 400 for bad input, 409 for a taken name | `src/account/server.ts`, `src/app/api/account/signup/route.ts`, `src/ui/AccountModal.tsx` | built | `npm test src/app/api/account` |
| Log in, log out | `POST /api/account/login`, `POST /api/account/logout`, `GET /api/account` | A wrong password and an unknown name get the same 401. Log out deletes the session and clears this device's save (settings stay) | `src/account/server.ts`, `src/account/client.ts`, `src/app/api/account/` | built | `npm test src/account` |
| Progress sync | Automatic after log in and a second after any save change | `PUT /api/account/progress` with `{ save }` merges it into the `progress` row: a finished game beats an unfinished one, the account keeps its token per day, settings follow the device. Tokens new to the account claim their anonymous times. 401 without a session, 400 for a bad save, 413 over 512 KB | `src/storage/save.ts`, `src/account/server.ts`, `src/app/api/account/progress/route.ts`, `src/leaderboard/store.ts` | built | `npm test src/storage src/app/api/account` |
## Puzzles

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Puzzle format | `Puzzle` type | One case per UTC day: PR title, description, file, before, after, fixed, test, answer line and reason, comment, 2 leads, saved proof failure | `src/puzzle/puzzle.ts` | built | `npm run lgtm-dev -- puzzle <date>` |
| Puzzle store | `puzzleStore()` (needs `DATABASE_URL`) | The `puzzles` table, keyed on date with a unique number. `save` refuses a day that has a case unless `replace`. `all` is newest first. RLS on, no policies. `MemoryPuzzles` for tests | `src/puzzle/store.ts`, `prisma/schema.prisma`, `prisma/migrations/20261201000000_puzzles/migration.sql` | built | `npm run lgtm-dev -- dbtest` |
| Seed puzzles | `npx prisma db seed` (`npm run db:up` runs it) | Loads `prisma/seed/puzzles/<date>.json` into the db, skipping days that have a case, so it never overwrites. `check` proves every seed file | `prisma/seed.ts`, `src/puzzle/files.ts`, `scripts/check-puzzles.ts` | built | `npm run db:up`, then `npm run lgtm-dev -- env` |
| Daily puzzles | `npm run dev` (at start, then hourly), or `npm run make-puzzle -- --upcoming` | `ensureUpcoming` makes today's and tomorrow's case when missing, so the UTC day change never finds an empty day. One failed day does not stop the other | `scripts/make-puzzle/daily.ts`, `tools/dev/next-dev.ts` | built | `npm test scripts/make-puzzle/daily.test.ts`, then `npm run lgtm-dev -- env` after `npm run dev` |
| Daily puzzles in production | Vercel Schedule `daily-cases`, hourly | `POST /api/jobs/daily-cases` (private, `schedule/v1beta` trigger) runs `ensureUpcoming` on the db of its deploy. Each proof runs in a Vercel Sandbox made from the snapshot pinned in `configs/proof-snapshot.json`, with no network, `persistent: false`, stopped and deleted in a `finally`, so the dashboard list stays empty. The log line `proof ran in sandbox` keeps its name, exit code, time and the last 2 KB of the test output, and a failed cleanup logs `sandbox cleanup failed` with the name. All of it shares one 270s deadline (model call, sandbox create and command), and sandbox output is capped at 64 KB. A day another run made in the meantime is not a failure. A failed day throws, so it shows in the schedule history. Schedules start active in production and inactive in Preview | `src/app/api/jobs/daily-cases/route.ts`, `scripts/proof/sandbox.ts`, `vercel.json` | built | `npm test src/app/api/jobs`, `LGTM_SANDBOX_TEST=1 npm test scripts/proof`, then `vercel schedules invoke daily-cases` and `vercel schedules executions list daily-cases` |
| Proof snapshot | `npm run proof:snapshot` | Makes a sandbox, installs the repo's vitest version, snapshots it with no expiry, smoke tests a fresh sandbox from it, and pins the id in `configs/proof-snapshot.json`. Its two helper sandboxes are deleted after, the snapshot itself never expires. Rerun after a vitest upgrade. Needs `VERCEL_OIDC_TOKEN` (`vercel env pull`) | `scripts/proof/build-snapshot.ts` | built | `npm run proof:snapshot`, then `LGTM_SANDBOX_TEST=1 npm test scripts/proof` |
| Puzzle checks | `npm run check-puzzles` | Every file: the answer is an added line, the fix changes it, the file name matches the date, the difficulty matches the day's drawn difficulty, and the proof still fails on the PR and passes on the fix with the same failure line | `scripts/check-puzzles.ts`, `scripts/proof/prove.ts`, `scripts/proof/runners.ts` | built | `npm run lgtm-dev -- check` |
| Drawn difficulty | `difficultyFor(date)` | From 2026-12-04 a hash of the date draws easy 50%, medium 25%, hard 25%, fixed per date. Earlier days keep the old weekday schedule (Mon and Tue easy, Wed and Thu medium, Fri hard, weekends medium) | `src/game/game.ts` | built | `npm run lgtm-dev -- env` |
| Puzzle maker | `makePuzzle` in code | Prompt, zod shape check, proof run and up to 3 retries with the problems fed back, through any `Drafter` | `scripts/make-puzzle/make.ts` | built | `npm test scripts/make-puzzle/make.test.ts` |
| Make a puzzle | `npm run make-puzzle -- [date] [--model <id>] [--replace] [--upcoming] [--sandbox]` | Drafts a case for the date (today UTC by default) with the AI SDK and the OpenAI provider (`OPENAI_API_KEY` from the shell, `.env` or `.env.local`), runs `makePuzzle` (shape check, proof, up to 3 tries with feedback) and saves it in the puzzle store. The prompt lists the last 14 titles, and a draft that repeats one is sent back. The model is `--model`, else `LGTM_MODEL`, else `gpt-6.1-terra` (an OpenAI model id). The case number follows the calendar. Refuses a date that has a case unless `--replace`. `--sandbox` proves in a Vercel Sandbox instead of local vitest | `scripts/make-puzzle/cli.ts`, `scripts/make-puzzle/save.ts`, `scripts/make-puzzle/drafter.ts`, `scripts/make-puzzle/meta.ts` | built | `npm run make-puzzle -- <date>`, then `npm run lgtm-dev -- puzzle <date>` |
| Languages | `src/languages.ts` | One entry per language plus a runner in `scripts/proof/runners.ts`, which the compiler asks for. TypeScript only for now | `src/languages.ts`, `scripts/proof/runners.ts` | built | `npm run typecheck` |
| Real bugs from open source | n/a | Puzzles from bugs that shipped and got fixed | `scripts/make-puzzle/` | planned | `npm run lgtm-dev -- puzzle <date>` |

Gotchas:

- A made puzzle is proven but not checked for taste. Read it with `npm run lgtm-dev -- puzzle <date>` before it ships: is the bug fair, does the title give it away, do the leads name the line.
- The proof runs real `npx vitest` in `node_modules/.cache/lgtm-proof/`, so `check-puzzles` and `puzzle` take a few seconds each.

## Dev tool (`npm run lgtm-dev`)

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| check | `npm run lgtm-dev -- check [--build]` | Lint, types, tests, puzzle checks and the feature map check in parallel, as one table with the tail of each failure. `--build` then runs `next build` into the scratch build folder, after the rest so tsc never reads half written types. Exit 1 on any failure | `tools/dev/commands/check.ts` | built | `npm run lgtm-dev -- check` |
| featuremap | `npm run lgtm-dev -- featuremap [--check]` | Row counts by status, and every built or building row whose code paths are missing. `--check` exits 1 on drift or an empty map | `tools/dev/commands/check.ts`, `tools/dev/lib/featureMap.ts` | built | `npm run lgtm-dev -- featuremap --check` |
| env | `npm run lgtm-dev -- env [--days <n>]` | node, npm, the UTC day against the local date, whether `LGTM_SECRET`, `OPENAI_API_KEY` and `LGTM_MODEL` are set in the shell, `.env` or `.env.local` (names only), who holds port 3000, times per case, and puzzle coverage for the next days | `tools/dev/commands/env.ts`, `tools/dev/lib/coverage.ts` | built | `npm run lgtm-dev -- env` |
| puzzle | `npm run lgtm-dev -- puzzle [date] [--no-proof]` | One puzzle: case, title, answer line and the culprit's code, leads, saved failure, shape checks and a fresh proof run. Exit 1 on any problem | `tools/dev/commands/puzzle.ts` | built | `npm run lgtm-dev -- puzzle 2026-11-29` |
| serve | `npm run lgtm-dev -- serve [--port <n>] [--keep]` | `next dev` from source on a free port, with `LGTM_DIST_DIR=.next/lgtm-dev` and its own scratch database. Prints url, pid, database and log. Refuses a `DATABASE_URL` that is not on localhost. Stops it unless `--keep` | `tools/dev/commands/app.ts`, `tools/dev/lib/server.ts` | built | `npm run lgtm-dev -- serve` |
| pages | `npm run lgtm-dev -- pages [--url <u>]` | Fetches every page and the stats API and checks each status code and the text it should show for today's puzzles | `tools/dev/commands/app.ts`, `tools/dev/lib/pages.ts` | built | `npm run lgtm-dev -- pages` |
| round | `npm run lgtm-dev -- round [--url <u>] [--solvers <n>]` | Seeds n finished games, then plays one over the API: open (200), result (200), resend (409), stats with token (200), open yesterday (400), bad token (401) | `tools/dev/commands/app.ts`, `tools/dev/lib/round.ts` | built | `npm run lgtm-dev -- round` |
| dbtest | `npm run lgtm-dev -- dbtest [--keep]` | A throwaway `postgres:17-alpine` in Docker on a free port from 55432: `prisma migrate deploy`, the store tests against it (`TEST_DATABASE_URL`), and a check that RLS is on for `times`. Removes the container unless `--keep`, which prints its url | `tools/dev/commands/dbtest.ts` | built | `npm run lgtm-dev -- dbtest` |
| play | `npm run lgtm-dev -- play [--url <u>]` | A headless browser opens today's case, takes a lead, misses once, solves, copies the share card and saves screenshots | `tools/dev/commands/play.ts` | planned | `npm run lgtm-dev -- play` |

`.claude/skills/lgtm-control/scripts/lgtm-dev` runs the same tool from any folder.

## Infra

| Feature | Reach | Does | Code | Status | Verify |
|---|---|---|---|---|---|
| Logging | Server logs from the case routes, the puzzle maker and make-puzzle | One pino `log`: pretty lines in dev, JSON lines in production, silent in tests, `LOG_LEVEL` to change it. Logs case opened, result recorded, rejected opens and results with status, stats reads at debug, and each rejected draft with its problems. Tokens print as `[redacted]`. Deployed, each line also goes to PostHog Logs as OTLP (service `lgtm`) after redaction, through `@vercel/otel`. `@vercel/otel` only flushes traces at request end, so each line also flushes the log provider through `waitUntil` from `@vercel/functions`, keeping the function alive until the logs are sent. Flushes run one after another, since the SDK skips an overlapping one. A rejected export (bad token, outage) prints an OpenTelemetry error to stderr, so it shows in the Vercel function logs, never in PostHog. Only when `NEXT_PUBLIC_POSTHOG_KEY` is set | `src/log/log.ts`, `next.config.ts`, `src/log/otel.ts`, `src/instrumentation.ts` | built | `npm test src/log`, then a prod build with `NEXT_PUBLIC_POSTHOG_HOST` at a local OTLP receiver and one `POST /api/cases/<today>/open` |
| PostHog MCP | Local scope per person: `claude mcp add --transport http posthog https://mcp.posthog.com/mcp -s local`, then `/mcp` to sign in | Lets an agent query PostHog Logs and events, mine log patterns, and manage log alerts from Claude Code. Not in the repo, and OAuth per person, so no key anywhere. See Triage with PostHog in SKILL.md | n/a | built | `/mcp` shows `posthog` connected, then ask for error logs from `lgtm` in the last hour |
| Favicon | Browser tab, home screen | `icon.svg`: the tilted yellow tile with an ink check, readable at 16px and on dark tabs. `apple-icon.png` at 180px for iOS | `src/app/icon.svg`, `src/app/apple-icon.png` | built | `npm run lgtm-dev -- pages`, then look at the tab |
| Share card | Link previews (Slack, X, iMessage), the GitHub repo card | `opengraph-image.png` and `twitter-image.png` (1200x630): the logo, the headline and a diff stamped case closed. `metadataBase` is `VERCEL_PROJECT_PRODUCTION_URL`, so previews use the custom domain. `.github/assets/social-preview.png` (1280x640) is uploaded by hand in the repo's Settings > Social preview | `src/app/layout.tsx`, `src/app/opengraph-image.png`, `src/app/twitter-image.png` | built | `curl -s <prod url> \| grep -o '<meta property="og:image"[^>]*>'` |
| Dev server | `npm run dev` | Runs `db:up` first, then `next dev` on the first free port from 3000 up (another app often holds 3000), or on `PORT` when set. Prints the url it picked | `tools/dev/next-dev.ts`, `tools/dev/lib/port.ts` | built | `npm test tools/dev/lib/port.test.ts` |
| Local db | `npm run db:up` (`npm run dev` runs it), `npm run db:down` | Postgres 17 in Docker on port 5442 (5432 and 5433 are often taken), data kept in the `lgtm-db` volume. `db:up` waits for the healthcheck, then runs `prisma migrate deploy`. `.env` points `DATABASE_URL` and `DIRECT_URL` at it | `docker-compose.yml`, `package.json` | built | `npm run lgtm-dev -- env` shows `local db running`, then `npm run lgtm-dev -- round --url <dev url>` |
| Scratch build folder | `LGTM_DIST_DIR` | `next.config.ts` reads it as `distDir`, so lgtm-dev never touches the `.next` of a running `next dev`. `.next/lgtm-dev/types` is listed in tsconfig's include, else Next rewrites tsconfig.json | `next.config.ts`, `tsconfig.json` | built | `npm run lgtm-dev -- serve`, then `git diff tsconfig.json` |
| PR template | Opening a pull request on GitHub | Changes, Why, How, and QA / proof sections | `.github/pull_request_template.md` | built | `cat .github/pull_request_template.md` |
| Vercel deploy | https://www.lgtmdev.com (`lgtmdev.com` 308s to www) | Vercel project `lgtm`, production branch `main`. Prisma Postgres from the Vercel Marketplace sets `DATABASE_URL` for Production and Preview. `LGTM_SECRET` is set in every environment. Migrations and seed run by hand against the prod url. Only `main` and `staging` deploy: the `vercel.json` ignore command skips every other branch. `staging` serves staging.lgtmdev.com on its own Prisma Postgres (`lgtm-staging`), through a `DATABASE_URL` scoped to Preview on the `staging` branch | `next.config.ts`, `vercel.json`, `prisma/` | built | `npm run lgtm-dev -- pages --url https://www.lgtmdev.com` |
| Promote to production | Actions > Promote staging to main (run by hand) | Fast-forwards `main` to `staging` with a write deploy key (`PROMOTE_DEPLOY_KEY`), the only actor `main-rule` lets push. Fails if `main` has commits `staging` lacks, and does nothing when they match. `staging-rule`: squash PRs with a code owner review, linear history, signed commits | `.github/workflows/promote.yml` | built | run it, then `gh run watch` and `vercel ls` shows a production deploy from `main` |
