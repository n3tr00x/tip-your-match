# Server actions (Vitest, node, mocked boundaries)

Actions in `lib/actions/*.ts` glue together: session → zod validation → domain rule → prisma → `refresh()`/`redirect()`. A unit test mocks the edges (session, prisma, `next/*`, queries) and checks what the action *decides*: which state it returns, which Polish message, whether it writes, refreshes or redirects. Runs with the existing config, so no setup is needed.

The recipe below was verified against this repo (Vitest 5.1, `savePrediction` and `joinLeague`).

## Contents
- What to mock and why
- Helpers
- Case checklist per action
- Full example: `savePrediction`
- Redirect, P2002 and better-auth errors
- Mock hygiene

## What to mock and why

| Module | Why it must be mocked | Mock |
| --- | --- | --- |
| `@/lib/session` | `requireSession` reads `headers()` (request-only) and imports `server-only` | `{ requireSession: vi.fn().mockResolvedValue({ user: { id: 'user-1' } }) }` |
| `@/lib/prisma` | throws at import without `DATABASE_URL`; we don't want a DB here | object with only the methods the action uses, each `vi.fn()` |
| `next/cache` | `refresh()` needs a request context | `{ refresh: vi.fn() }` |
| `next/navigation` | `redirect()` throws a special error | `redirect` that throws `new Error('NEXT_REDIRECT:' + url)` |
| `@/lib/<domain>/queries` | imports `server-only` + prisma | each used query as `vi.fn()` |
| `@/lib/auth` / `next/headers` (profile) | better-auth instance needs env + DB | `{ auth: { api: { updateUser: vi.fn() } } }`, `{ headers: vi.fn().mockResolvedValue(new Headers()) }` |

Keep **real**: zod schemas, `rules.ts`, `scoring.ts`, `code.ts`, `@/app/generated/prisma/client` (needed for `Prisma.PrismaClientKnownRequestError`). Mocking those would test nothing.

If a test imports a module that has `import 'server-only'` and you can't mock that module, add `vi.mock('server-only', () => ({}))` — the package isn't installed (Next aliases it), so the import fails with "Cannot find package 'server-only'".

## Helpers

```ts
function makeFormData(fields: Record<string, string>) {
	const formData = new FormData();

	for (const [key, value] of Object.entries(fields)) {
		formData.set(key, value);
	}

	return formData;
}
```

To test a *missing* field, leave it out of the object (then `formData.get` returns `null` — that's what hits zod's "required" message).

Initial state: pass the same shape the client uses, e.g. `{ success: false }`.

## Case checklist per action

Every action:
1. **Validation** — each zod message the user can see (empty, too short/long, wrong format), and that prisma was **not** called. Check the echoed `values`/`value` so the form keeps the input.
2. **Domain rule rejections** — not found, locked, limit reached, wrong season, already a member.
3. **Happy path** — exact prisma call (`toHaveBeenCalledWith(expect.objectContaining({ … }))` on the meaningful parts: `where`, `create`, `data`), returned state, `refresh` called once *or* `redirect` to the right URL.
4. **Unexpected error** — prisma rejects → generic Polish message, `console.error` called, no `refresh`/`redirect`.
5. **Session** — the user id from the session ends up in the write (proves a user can't act as someone else). Optional: `requireSession` rejecting propagates (the action doesn't swallow it).

Specifics:
- `savePrediction`: score `'0'` and `'20'` valid, `'21'`, `'-1'`, `'1.5'`, `'abc'` → `SCORE_ERROR`; `''`/`'  '` → `'Podaj wynik obu drużyn'`; whitespace trimmed (`' 2 '` saves `2`); errors deduplicated when both scores are invalid with the same message; fixture not found; lock — the action calls `isFixtureOpenForPrediction(fixture)` with the real clock, so freeze time with `vi.setSystemTime` and return a kickoff relative to it (exactly 5 min ahead → closed, 5 min + 1 s → open); non-`SCHEDULED` status → closed; upsert keyed by `userId_fixtureId`.
- `createLeague`: name trim/min 3/max 40; no current season → `SEASON_UNAVAILABLE_ERROR`; `countCreatedLeagues` = `LEAGUE_LIMITS.MAX_CREATED` → limit message, one below → creates; code collision retried (first `create` rejects with P2002, second resolves) and gives up after 3 attempts (generic error); success → `redirect('/leagues/<id>')`; member created with `joinedRound = current.round`.
- `joinLeague`: code normalised before lookup (`' abc 234 '` → `where: { code: 'ABC234' }`), wrong length message; not found; already member (from `members` array) **and** via P2002 race; league from another season; `_count.members = MAX_MEMBERS` → limit message; success → `leagueMember.create` with `joinedRound` then redirect.
- `leaveLeague`: admin → `league.deleteMany` count 1 → redirect without touching memberships; non-admin member → `leagueMember.deleteMany`; neither → `'Nie należysz do tej ligi'`.
- `updateProfile`: schema messages; better-auth `APIError` → its message returned; other error → generic message (note: this one uses a comma — `'Wystąpił nieoczekiwany błąd, spróbuj ponownie później.'`); success → `refresh`.
- `lib/actions/auth.ts` predates the conventions — ask before testing it.

## Full example: `savePrediction`

```ts
import { refresh } from 'next/cache';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { savePrediction } from '@/lib/actions/predictions';
import { prisma } from '@/lib/prisma';

vi.mock('@/lib/session', () => ({
	requireSession: vi.fn().mockResolvedValue({ user: { id: 'user-1' } }),
}));
vi.mock('@/lib/prisma', () => ({
	prisma: {
		fixture: { findUnique: vi.fn() },
		prediction: { upsert: vi.fn() },
	},
}));
vi.mock('next/cache', () => ({ refresh: vi.fn() }));

const NOW = new Date('2026-08-15T18:00:00Z');
const LOCK_MS = 5 * 60_000; // PREDICTION_LOCK_MINUTES
const UNEXPECTED_ERROR = 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie później.';

function makeFormData(fields: Record<string, string>) { … }

function mockFixture(kickoffInMs: number, status = 'SCHEDULED') {
	vi.mocked(prisma.fixture.findUnique).mockResolvedValue({
		kickoff: new Date(NOW.getTime() + kickoffInMs),
		status,
	} as Awaited<ReturnType<typeof prisma.fixture.findUnique>>);
}

describe('savePrediction', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.clearAllMocks();
	});

	describe('when the score is invalid', () => {
		it.each(['21', '-1', '1.5', 'abc'])('rejects %s without touching the database', async (homeScore) => {
			const state = await savePrediction(
				{ success: false },
				makeFormData({ fixtureId: 'fixture-1', homeScore, awayScore: '0' }),
			);

			expect(state).toEqual({
				success: false,
				errors: ['Wynik musi być liczbą całkowitą od 0 do 20'],
				values: { homeScore, awayScore: '0' },
			});
			expect(prisma.fixture.findUnique).not.toHaveBeenCalled();
		});
	});

	it('rejects a fixture exactly at the lock deadline', async () => {
		mockFixture(LOCK_MS);

		const state = await savePrediction(
			{ success: false },
			makeFormData({ fixtureId: 'fixture-1', homeScore: '1', awayScore: '0' }),
		);

		expect(state.errors).toEqual(['Typowanie na ten mecz jest już zamknięte']);
		expect(prisma.prediction.upsert).not.toHaveBeenCalled();
	});

	it("saves the session user's prediction and refreshes the page", async () => {
		mockFixture(LOCK_MS + 1000);

		const state = await savePrediction(
			{ success: false },
			makeFormData({ fixtureId: 'fixture-1', homeScore: ' 2 ', awayScore: '0' }),
		);

		expect(state).toEqual({ success: true, values: { homeScore: ' 2 ', awayScore: '0' } });
		expect(prisma.prediction.upsert).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { userId_fixtureId: { userId: 'user-1', fixtureId: 'fixture-1' } },
				create: { userId: 'user-1', fixtureId: 'fixture-1', homeScore: 2, awayScore: 0 },
			}),
		);
		expect(refresh).toHaveBeenCalledOnce();
	});

	it('returns a generic error and logs when the database fails', async () => {
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(prisma.fixture.findUnique).mockRejectedValue(new Error('connection lost'));

		const state = await savePrediction(
			{ success: false },
			makeFormData({ fixtureId: 'fixture-1', homeScore: '1', awayScore: '0' }),
		);

		expect(state.errors).toEqual([UNEXPECTED_ERROR]);
		expect(consoleError).toHaveBeenCalled();
		expect(refresh).not.toHaveBeenCalled();
	});
});
```

Note `values` echoes the raw input (`' 2 '`), not the parsed number — that's what the form re-renders.

## Redirect, P2002 and better-auth errors

```ts
import { redirect } from 'next/navigation';

import { Prisma } from '@/app/generated/prisma/client';

vi.mock('next/navigation', () => ({
	redirect: vi.fn((url: string) => {
		throw new Error(`NEXT_REDIRECT:${url}`);
	}),
}));
vi.mock('@/lib/leagues/queries', () => ({
	getCurrentSeasonRound: vi.fn().mockResolvedValue({ seasonId: 'season-1', round: 7 }),
	countCreatedLeagues: vi.fn(),
}));

// success path ends in a redirect → the promise rejects
await expect(joinLeague({ success: false }, makeFormData({ code: ' abc 234 ' }))).rejects.toThrow(
	'NEXT_REDIRECT:/leagues/league-1',
);
expect(redirect).toHaveBeenCalledWith('/leagues/league-1');

// unique-constraint race
vi.mocked(prisma.leagueMember.create).mockRejectedValue(
	new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
		code: 'P2002',
		clientVersion: 'test',
	}),
);
```

Throwing from the `redirect` mock mirrors Next: code after `redirect()` must not run. A test that sees the error thrown also proves `redirect` sits outside the `try/catch` (otherwise the catch would turn it into the generic message).

For `updateProfile`, create the better-auth error with `new APIError('BAD_REQUEST', { message: '…' })` from `better-auth` and assert the message is passed through.

## Mock hygiene

- `vi.mock` calls are hoisted above imports; factories can't use variables from the test file unless created with `vi.hoisted(() => …)`.
- `vi.clearAllMocks()` in `afterEach` clears calls but **keeps** `mockResolvedValue` implementations set in the factory (like the session) — that's usually what you want. Use `mockReset()` on a specific mock if a test changed its implementation and the next one relies on the default.
- `mockResolvedValue` with a partial prisma row needs a cast; cast to the method's return type (`as Awaited<ReturnType<typeof prisma.x.findUnique>>`) rather than `any`.
- Don't assert on the entire prisma argument when only `where`/`data` matter — `expect.objectContaining` keeps tests stable when a `select` changes.
