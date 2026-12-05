---
name: tip-your-match-testing
description: Write, review and plan tests for the tip-your-match app (Next.js 16 + Prisma 7 + better-auth) with Vitest, React Testing Library and Playwright. Covers pure lib logic (scoring, prediction lock, rounds, dates), server actions with mocked prisma/session/next, client components and forms (useActionState, Base UI), Prisma integration tests against a local test database, and a beginner-friendly e2e (Playwright) guide. Use this skill whenever the user asks to write, add, fix, extend or review tests or test cases in this repo, mentions Vitest, RTL, jsdom, mocks, coverage, e2e or Playwright, says "napisz testy", "dopisz testy", "przetestuj", "jak to przetestować", "coach me", or has just added logic in lib/ or a component and wants it covered — even if they don't name a tool.
---

# Testing tip-your-match

This skill helps write tests that protect the app's real rules (scoring, prediction lock, league limits, Polish messages), not tests that restate the implementation. It reflects how this repo is set up today and what the user expects from Claude.

## Two modes

**Writer (default).** Write complete, runnable test files that follow the conventions below, run them, and report the result.

**Coach (on request).** When the user says things like "coach me", "naucz mnie", "podpowiedz", "sam napiszę", "chcę to napisać sam", don't hand over a finished file. Instead give:
1. the list of cases worth testing (and why each one matters for the domain),
2. what to mock and what to keep real,
3. API hints (function names, matcher names, one-line snippets at most),
4. where the file goes,
and then offer to review what they write. When reviewing, point to lines and explain the problem; give the fix as a hint unless they ask for code.

## Dependencies and config belong to the user

The user installs packages and edits tooling config themselves — they are learning testing through this project. So:
- Do **not** run `pnpm add`, edit `package.json`, `vitest.config.mts`, create setup files, `.env.test`, `playwright.config.ts` or CI workflows.
- If a test needs something that isn't there yet, give a short, numbered setup guide (command + what it does + why) from the matching reference file, then still write the test file so it is ready once setup is done. Say clearly that it won't run until then.
- Test code itself (files under `__tests__/`, helpers under `__tests__/helpers/`, e2e specs) is fine to write in writer mode.
- Read-only checks and running existing test commands are fine.

## Workflow

### 1. Pick the layer

| What is being tested | Layer | Reference |
| --- | --- | --- |
| Pure functions in `lib/**` (no prisma, no `next/*`): `scoring.ts`, `predictions/rules.ts`, `*/rounds.ts`, `date.ts`, `football-api/mappers.ts`, zod schemas | Unit (node) | `references/lib-logic.md` |
| `lib/actions/*.ts` server actions | Unit with mocks (node) | `references/server-actions.md` |
| `components/**` client components, forms, the ranking table | Component (jsdom + RTL) | `references/components.md` |
| `lib/*/queries.ts`, `$queryRaw` ranking SQL, `syncPredictionPoints`, `syncFixtures` writes | DB integration (real Postgres) | `references/db-integration.md` |
| Whole user flows across pages (login → predict → ranking), async Server Components (`app/**/page.tsx`), `proxy.ts` redirects | E2E (Playwright) | `references/e2e-playwright.md` |

Read only the reference you need. Notes that drive the choice:
- Async Server Components can't be rendered by Vitest (Next 16 docs: `node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md`). Pull the logic they use into `lib/` and unit-test it, and cover the page itself with e2e.
- If logic worth testing is buried in a component or action, it's fine to suggest extracting a pure function into `lib/<domain>/` — that's usually the cheapest test. In writer mode mention the refactor; don't silently restructure production code.
- For queries, mocking prisma only proves you called prisma the way you wrote it. Prefer DB integration for anything with real filtering/aggregation (especially `$queryRaw`); a mocked test is acceptable for simple branching around a query.

### 2. Check prerequisites (read-only)

Look at `package.json` and `vitest.config.mts` before writing:

| Layer | Needs | Currently (as of the `feat/vitest` branch) |
| --- | --- | --- |
| Unit / server actions | `vitest` | ✅ installed, `environment: 'node'`, include `__tests__/**/*.test.{ts,tsx}` |
| Components | `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, `@vitejs/plugin-react`, a jsdom project in the config | ❌ verify again — may have been added since |
| DB integration | separate local test DB, `.env.test`, a `db` Vitest project, migrate before run | ❌ verify again |
| E2E | `@playwright/test`, `playwright.config.ts`, browsers installed | ❌ verify again |

The right-hand column is a snapshot; trust what the files say now.

### 3. Derive cases from the domain, then read the code

Start from the rules in `AGENTS.md` ("Domain rules") and the constants in `rules.ts` / `scoring.ts`, then read the code to find branches. Good cases in this project usually come from:
- **Boundaries**: lock deadline = kickoff − `PREDICTION_LOCK_MINUTES` (exactly at it is closed, 1 ms before is open); score 0 and 20 valid, 21/−1/1.5/empty invalid; name length `PROFILE_LIMITS`, `CODE_LENGTH`, `LEAGUE_LIMITS.MAX_CREATED` / `MAX_MEMBERS` (at the limit vs one below).
- **Status matrix**: `SCHEDULED | LIVE | FINISHED | POSTPONED | CANCELLED` — which ones are playable, predictable, scored.
- **Nulls**: `homeScore/awayScore = null` on unfinished fixtures, `points = null` until scored, `currentRound` undefined.
- **Scoring**: exact (3), correct outcome incl. draws with different scores (1), miss (0) — use `POINTS`, never literal numbers.
- **Time zones**: Europe/Warsaw, DST switch, kickoff late UTC = next day in Warsaw.
- **Error paths**: zod failure messages (Polish, verbatim), not found, unique-constraint `P2002`, unexpected DB error → generic message + `console.error`.
- **Invariants**: idempotence (normalising a code twice), ordering (rounds sorted), sum consistency (ranking points = sum of `POINTS`).

If a test exposes what looks like a real bug, don't bend the test to pass — keep it, mark it (`it.fails` or a clear failing assertion), and report the bug to the user with the scenario.

### 4. Write the tests — conventions

These match the existing tests (`__tests__/lib/match-outcome.test.ts`, `__tests__/lib/leagues/code.test.ts`, `__tests__/lib/date.test.ts`); read one of them before writing if you haven't.

- **Location**: `__tests__/` mirrors the source tree — `lib/predictions/rules.ts` → `__tests__/lib/predictions/rules.test.ts`, `components/leagues/join-league-form.tsx` → `__tests__/components/leagues/join-league-form.test.tsx`. Kebab-case. `.test.ts` for node, `.test.tsx` when rendering JSX.
- **Imports**: explicit `import { describe, expect, it, vi } from 'vitest'` (no globals), `@/` alias only, Prisma types from `@/app/generated/prisma/client` (or `/enums`, `/models`). Import order is enforced by `simple-import-sort` — run `pnpm lint --fix`.
- **Naming**: `describe('<functionOrComponent>')`, nested `describe('when …')` for contexts, `it('<does what> …')` in English, describing behaviour, not implementation.
- **Tables**: `it.each([{ …, expected }])('returns "$expected" for $homeScore:$awayScore', …)` with object rows and `$field` interpolation.
- **Constants over magic numbers**: import `POINTS`, `CODE_LENGTH`, `CODE_ALPHABET`, `LEAGUE_LIMITS`, `PROFILE_LIMITS` so tests follow rule changes. Exception: when the number *is* the spec (e.g. the 5-minute lock, which is not exported) — write it as a named local const with a comment.
- **Polish strings**: assert user-facing messages verbatim (`'Typowanie na ten mecz jest już zamknięte'`) — they are part of the contract.
- **Time**: prefer the function's `now` parameter (`isFixtureOpenForPrediction(fixture, now)`, `getCurrentRound(fixtures, now)`). When the code reads the clock itself (`new Date()` default in actions), use `vi.useFakeTimers()` + `vi.setSystemTime(…)` in `beforeEach` and `vi.useRealTimers()` in `afterEach`. Use UTC ISO strings with `Z`, and state expected Warsaw values (see the comment at the top of `date.test.ts`).
- **Test data**: a small factory in the test file, typed with the real model, e.g. `function makeFixture(overrides: Partial<Fixture> = {}): Fixture { return { id: 'fixture-1', …, ...overrides }; }`. Move it to `__tests__/helpers/factories.ts` once two files need it.
- **One reason to fail per test**; arrange/act/assert separated by blank lines; no logic (loops with conditions) inside assertions except over generated samples, as in `code.test.ts`.
- **Mocks**: `vi.mock` at the top of the file (it's hoisted), `vi.mocked(fn)` for typed access, reset between tests (`vi.clearAllMocks()` in `afterEach`, or `mockReset` where implementations differ per test).

### 5. Verify

Run, in this order, and fix anything that is your fault:
1. `pnpm test:run <path-to-new-test>` — must pass (or fail only on a reported real bug).
2. `pnpm exec prettier --write <files>` then `pnpm lint --fix` (import order).
3. For bigger changes, the whole `pnpm test:run`.

If the layer's prerequisites are missing, skip running and say so explicitly.

### 6. Report

Keep it short: which files, which cases (grouped), anything skipped and why, any suspected bug, and — if setup is needed — the numbered setup steps. In coach mode, the report *is* the deliverable.

## Project-specific gotchas (details in references)

- `server-only` is **not resolvable** in Vitest (Next aliases it internally). Any module that imports it (`lib/session.ts`, `lib/*/queries.ts`) fails with "Cannot find package 'server-only'" unless you either mock the importing module or add `vi.mock('server-only', () => ({}))`.
- `lib/prisma.ts` throws at import when `DATABASE_URL` is missing — mock `@/lib/prisma` in unit tests.
- `redirect()` from `next/navigation` throws by design; in action tests mock it to throw a recognisable error and assert with `rejects.toThrow(...)`.
- `refresh()` from `next/cache` must be mocked; assert it's called only on success.
- `requireSession` is wrapped in React `cache` and reads `headers()` — always mock `@/lib/session`.
- The UI is Base UI (not Radix) — prefer role/label queries; see `references/components.md` for jsdom polyfills.
- Never point tests that write data at a non-local database (Neon) — see the guard in `references/db-integration.md`.
