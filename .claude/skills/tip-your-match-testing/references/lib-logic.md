# Pure lib logic (Vitest, node)

This is the cheapest and most valuable layer in this project: the rules that decide points, locks and rounds are plain functions. Runs with the existing config, so no setup is needed.

## Contents
- Patterns
- Building `Fixture` test data
- Candidates and the cases that matter
- Example: prediction lock

## Patterns

**Table tests** for input → output mappings (see `__tests__/lib/match-outcome.test.ts`):

```ts
it.each([
	{ prediction: [2, 1], result: [2, 1], expected: POINTS.EXACT },
	{ prediction: [1, 0], result: [3, 1], expected: POINTS.OUTCOME },
])('returns $expected for $prediction vs $result', ({ prediction, result, expected }) => { … });
```

**Boundaries**: test exactly on the edge and one unit on each side. For time, the unit is 1 ms (`new Date(deadline.getTime() - 1)`).

**Invariants and properties** when the output is random or large (see `__tests__/lib/leagues/code.test.ts`): generate many samples once in the `describe` body and assert properties (length, alphabet, already normalised, uniqueness).

**Explicit `now`**: most time-dependent functions here accept `now = new Date()`. Pass it instead of faking timers; that keeps tests synchronous and obvious. Use fake timers only when the function under test has no `now` parameter.

**Time zones**: inputs as UTC ISO strings with `Z`; expected output in Europe/Warsaw. Include winter (UTC+1) and summer (UTC+2) and a late-evening UTC kickoff that crosses midnight in Warsaw. The existing `date.test.ts` also has a "time zone independence" block that sets `process.env.TZ` — reuse that idea if a new formatter is added.

**Zod schemas** (`lib/profile/schema.ts` and schemas inside actions): test with `safeParse`, assert `success` and the exact Polish `issues[].message`, plus the transformed output (`bio: '   '` → `null`, `trim`). Build boundary strings with `'a'.repeat(PROFILE_LIMITS.NAME_MAX + 1)`.

## Building `Fixture` test data

Many functions take full `Fixture` rows. Keep a typed factory so each test states only what matters:

```ts
import type { Fixture } from '@/app/generated/prisma/client';

function makeFixture(overrides: Partial<Fixture> = {}): Fixture {
	return {
		id: 'fixture-1',
		apiId: 1,
		seasonId: 'season-1',
		round: 1,
		kickoff: new Date('2026-08-15T18:00:00Z'),
		status: 'SCHEDULED',
		homeTeam: 'Legia Warszawa',
		homeTeamLogo: '',
		awayTeam: 'Lech Poznań',
		awayTeamLogo: '',
		homeScore: null,
		awayScore: null,
		createdAt: new Date('2026-07-01T00:00:00Z'),
		updatedAt: new Date('2026-07-01T00:00:00Z'),
		...overrides,
	};
}
```

Give fixtures distinct `id`/`apiId` when several are in one test (e.g. `makeFixture({ id: 'f2', apiId: 2, round: 2 })`), so `toEqual` failures are readable. Once two test files need it, move it to `__tests__/helpers/factories.ts`.

When a function only needs `Pick<Fixture, 'kickoff' | 'status'>`, pass just those fields — it documents the dependency.

## Candidates and the cases that matter

Already covered: `lib/date.ts`, `lib/leagues/code.ts`, `lib/match-outcome.ts`, `lib/profile/format.ts`. Not yet:

### `lib/predictions/scoring.ts`
- `calculatePoints`: result with `null` home or away → `null`; exact → `POINTS.EXACT`; same winner but different score → `POINTS.OUTCOME`; **draw predicted, different draw result (1:1 vs 2:2) → `POINTS.OUTCOME`**; wrong outcome → `POINTS.MISS`; 0:0 exact.
- `sumScoredPoints`: empty array → `null`; all `null`/`undefined` → `null`; mix → sum of the numbers only; a single `0` → `0` (not `null` — 0 points scored is different from "not scored yet").

### `lib/predictions/rules.ts`
- `getPredictionDeadline`: kickoff minus 5 minutes (the constant isn't exported; name it locally, e.g. `const LOCK_MINUTES = 5 // PREDICTION_LOCK_MINUTES`).
- `isFixtureOpenForPrediction`: `SCHEDULED` and now 1 ms before deadline → `true`; now exactly at the deadline → `false` (strict `<`); after kickoff → `false`; every other status (`LIVE`, `FINISHED`, `POSTPONED`, `CANCELLED`) → `false` even far before the deadline (use `it.each` over statuses).

### `lib/schedule/rounds.ts`
- `isPlayable`: false only for `POSTPONED`, `CANCELLED`.
- `groupFixturesByRound`: groups, sorts rounds ascending even when input is unsorted, keeps fixture order within a round, empty → `[]`.
- `getCurrentRound`: no playable fixtures → `undefined`; nothing started → lowest round; last started round fully `FINISHED` and next exists → next round; last started round finished but no next round → that round; last started round partly finished → that round; postponed/cancelled fixtures ignored when deciding.
- `resolveCurrentRound`: API `currentMatchday` known among fixtures → used; unknown or `undefined` → falls back to `getCurrentRound`.
- `getRoundState`: `currentRound` undefined → `'upcoming'`; above → `'upcoming'`; equal → `'current'`; below and completed (`FINISHED`/`CANCELLED` only) → `'finished'`; below and not completed → `'pending'`.
- `getRoundSummary`, `partitionRounds`, `getNextFixture` (first fixture still open at `now`), `getLastCompletedRound` (completed **and** at least one `FINISHED` — a round of only cancelled fixtures doesn't count).

### `lib/predictions/rounds.ts` → `getPredictableFixtures`
The trickiest function; worth a careful table. With `currentRound` undefined → all empty. Then:
- `round`: fixtures of the current round that are "on schedule" (within 3 days of the round's median kickoff of playable fixtures) and not `POSTPONED`; `undefined` if none.
- `moved`: open for prediction **and** kickoff within 7 days of `now` **and** (from an earlier round **or** off schedule, i.e. rescheduled > 3 days from its round's median).
- `awaitingDate`: `POSTPONED` fixtures from rounds ≤ current.
Build a scenario per rule; vary one fixture at a time.

### `lib/football-api/mappers.ts` → `mapMatchToFixtureData`
- Status mapping table: `SCHEDULED|TIMED → SCHEDULED`, `IN_PLAY|PAUSED|PENALTY_SHOOTOUT|EXTRA_TIME → LIVE`, `FINISHED|AWARDED → FINISHED`, `POSTPONED|SUSPENDED → POSTPONED`, `CANCELLED → CANCELLED`; unknown → throws `Unknown match status`.
- Field mapping: `utcDate` → `Date`, `matchday` → `round`, `crest` → logo, `score.fullTime` (nulls preserved).
- Build the input with a `makeMatch(overrides)` factory typed as `FootballDataMatch` from `lib/football-api/types.ts`.

### `lib/nav-links.ts` → `isLinkActive`
Exact match; nested path (`/leagues/abc` for `/leagues`); prefix that isn't a segment (`/leaguesx` → false).

### `lib/profile/schema.ts`
Name trimmed and min/max with the Polish messages; bio max, whitespace-only bio → `null`, `null` bio accepted.

### `components/predictions/prediction-result.tsx` → `getResultVariant`
It is a pure exported function living in a component file — testable in node (`.test.ts`) as long as the file doesn't import browser-only code. Map each `POINTS` value and `null`.

## Example: prediction lock

```ts
import { describe, expect, it } from 'vitest';

import type { FixtureStatus } from '@/app/generated/prisma/enums';

import { getPredictionDeadline, isFixtureOpenForPrediction } from '@/lib/predictions/rules';

// Mirrors PREDICTION_LOCK_MINUTES (not exported); the 5-minute lock is part of the spec.
const LOCK_MINUTES = 5;
const KICKOFF = new Date('2026-08-15T18:00:00Z');
const DEADLINE = new Date(KICKOFF.getTime() - LOCK_MINUTES * 60_000);

describe('getPredictionDeadline', () => {
	it(`returns the moment ${LOCK_MINUTES} minutes before kickoff`, () => {
		expect(getPredictionDeadline(KICKOFF)).toEqual(DEADLINE);
	});
});

describe('isFixtureOpenForPrediction', () => {
	describe('when the fixture is scheduled', () => {
		const fixture = { kickoff: KICKOFF, status: 'SCHEDULED' as const };

		it('is open 1 ms before the deadline', () => {
			expect(isFixtureOpenForPrediction(fixture, new Date(DEADLINE.getTime() - 1))).toBe(true);
		});

		it('is closed exactly at the deadline', () => {
			expect(isFixtureOpenForPrediction(fixture, DEADLINE)).toBe(false);
		});
	});

	it.each<FixtureStatus>(['LIVE', 'FINISHED', 'POSTPONED', 'CANCELLED'])(
		'is closed for a %s fixture even a day before kickoff',
		(status) => {
			const dayBefore = new Date(KICKOFF.getTime() - 24 * 60 * 60_000);

			expect(isFixtureOpenForPrediction({ kickoff: KICKOFF, status }, dayBefore)).toBe(false);
		},
	);
});
```
