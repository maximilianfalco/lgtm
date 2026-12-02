# lgtm

One PR. One bug. Find the line.

A daily code review puzzle. Every day there is one small TypeScript pull request with one real bug in it. Accuse the line a good reviewer would flag, name the charge, then see the proof: a test that fails on the PR and passes on the fix.

![Playing a case: a wrong guess, the right line, then the reveal with the fix and the proof](.github/assets/demo.gif)

## How to play

- You get 3 accusations. The right line solves the case. The right charge (bug, security, perf or breaks a caller) is a bonus.
- Stuck? Take a lead. There are 2, and they add 10 and 20 seconds to your time.
- The clock starts when you open the case. Your time goes on today's leaderboard, plus a percentile once 10 people have solved it.
- Cases get harder through the week. A new one opens at midnight UTC.
- No sign up needed. Your streaks live in your browser, or log in with a username and password (no email) to sync them across devices and show your name on the leaderboard.

## Run it locally

You need Node 22+, Docker and an OpenAI API key.

```bash
npm install
cp .env.example .env    # then set OPENAI_API_KEY
npm run dev
```

`npm run dev` does four things:

1. It starts Postgres in Docker (`docker-compose.yml`, port 5442).
2. It runs the Prisma migrations and loads the seed cases.
3. It starts Next.js on the first free port from 3000.
4. It makes today's and tomorrow's case if they are missing, then checks again every hour.

`npm run db:down` stops the database. The data stays in the `lgtm-db` volume.

## How a case is made

`npm run make-puzzle -- [date]` asks an OpenAI model (`gpt-6.1-terra` by default, or `LGTM_MODEL`) for a draft. A draft only becomes a case when:

1. It has the right shape, and the answer line is a line the PR added.
2. Its test fails on the PR and passes on the fix. Locally the test runs with vitest. On Vercel it runs in a Vercel Sandbox with no network, since the code is written by a model.
3. Its title does not repeat one of the last 14 cases.

A draft that fails goes back to the model with the problems, up to 3 times. In production a Vercel Schedule runs this every hour and fills in today and tomorrow when they are missing. The proof failure is saved with the case, so the reveal shows real test output without running code.

## Branches and releases

- `staging` is the default branch. Every PR goes into `staging`, squash merged. `staging` deploys to [staging.lgtmdev.com](https://staging.lgtmdev.com) with its own database. Other branches do not deploy.
- `main` is production. Nobody pushes or merges into it. To release, run **Promote staging to main** from the Actions tab. It fast-forwards `main` to `staging`, and Vercel deploys `main` to [lgtmdev.com](https://www.lgtmdev.com).

## Stack

Next.js 15 (App Router), React 19, Tailwind 4, Postgres with Prisma 7, the Vercel AI SDK with OpenAI, pino and Vitest.

## Checking a change

`npm run lgtm-dev -- <command>` gives you evidence that things work:

| Command | What it does |
|---|---|
| `check [--build]` | Lint, types, tests, the seed cases' proofs and the feature map, in parallel |
| `env` | The UTC case day, which env keys are set (names only), the local db, and which of the next 7 days have a case |
| `puzzle [date]` | One case in detail, with a fresh proof run |
| `pages` | Fetches every page on a scratch server and checks what it shows |
| `round` | Plays a case over the leaderboard API, plus the calls a cheater would try |
| `dbtest` | Runs the store tests on a throwaway Postgres and checks row level security |

Deployed server logs go to PostHog Logs. To query them from Claude Code, add the PostHog MCP for yourself: `claude mcp add --transport http posthog https://mcp.posthog.com/mcp -s local`, then `/mcp` to sign in.

`.claude/skills/lgtm-control/references/feature-map.md` lists every surface, where its code lives, and how to verify it.
