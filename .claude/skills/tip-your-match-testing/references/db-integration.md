# DB integration tests (Vitest + real local Postgres)

Mocked prisma tests only prove that the code *called* prisma the way it was written. For logic that lives in the database — `where` filters, relations, `updateMany` conditions, the ranking `$queryRaw` with `COUNT … FILTER`, unique constraints — run against a real Postgres with the real schema. These tests are slower and need setup, so keep them for the code where SQL/Prisma behaviour *is* the logic.

## Contents
- Safety first
- Setup guide (for the user to do)
- Writing the tests: factories, cleanup, transactions
- Candidates and what to check
- Example: `syncPredictionPoints`

## Safety first

These tests **delete data**. They must never run against Neon/production or the user's dev database with real data.
- Use a **separate** local database for tests (a second `prisma dev` instance), configured in `.env.test`, never `.env`.
- Guard at startup: refuse anything that isn't `localhost`/`127.0.0.1` — same idea as `assertLocalDatabase` in `scripts/seed-ranking.ts`. Fail loudly instead of guessing.
- Don't run `pnpm prisma:reset` (AGENTS.md says ask first). Migrating the *test* DB with `prisma migrate deploy` is fine once the user has set it up.

## Setup guide (for the user to do)

Give these as steps; don't create the files yourself.

1. **Start a second local Postgres just for tests** (keeps dev data safe), in a separate terminal:
   ```bash
   pnpm exec prisma dev --name test --port 51223 --db-port 51224 --shadow-db-port 51225
   ```
   Copy the TCP connection string it prints (`postgres://…@localhost:51224/…`). Ports are examples; anything free works.

2. **`.env.test`** (already gitignored by the `.env*` rule):
   ```dotenv
   DATABASE_URL="postgres://…@localhost:51224/…"
   FOOTBALL_API_SEASON=2026
   ```
   Only what the code under test reads via `requireEnvVariable()`.

3. **Global setup** `__tests__/setup/db-global.ts` — runs once before the DB tests: loads `.env.test`, checks the host, applies migrations.
   ```ts
   import { execSync } from 'node:child_process';

   import { config } from 'dotenv';

   const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

   export default function setup() {
   	config({ path: '.env.test', override: true, quiet: true });

   	const url = process.env.DATABASE_URL;
   	if (!url || !LOCAL_HOSTS.includes(new URL(url).hostname)) {
   		throw new Error(`DB tests run only against a local database (got: ${url})`);
   	}

   	// prisma.config.ts prefers DATABASE_URL_UNPOOLED; pin it to the test DB so a value
   	// from .env (e.g. Neon) can never be picked up by the migration.
   	execSync('pnpm exec prisma migrate deploy', {
   		stdio: 'inherit',
   		env: { ...process.env, DATABASE_URL_UNPOOLED: url },
   	});
   }
   ```
   Why `migrate deploy` and not `migrate dev`: it only applies existing migrations, never creates new ones or prompts. Why the `DATABASE_URL_UNPOOLED` override: `prisma.config.ts` uses it before `DATABASE_URL`, and `dotenv/config` there would load it from `.env`.

4. **A `db` Vitest project** next to `unit`/`components` (see `components.md` for the projects layout):
   ```ts
   {
   	extends: true,
   	test: {
   		name: 'db',
   		environment: 'node',
   		include: ['__tests__/db/**/*.test.ts'],
   		globalSetup: ['__tests__/setup/db-global.ts'],
   		setupFiles: ['__tests__/setup/db-env.ts'],
   		fileParallelism: false,
   	},
   },
   ```
   - Put DB tests in `__tests__/db/` (mirroring the source path inside it, e.g. `__tests__/db/lib/predictions/score-fixtures.test.ts`) and **exclude** that folder from the `unit` project (`exclude: ['__tests__/db/**']`), so `pnpm test:run` without a DB keeps working.
   - `__tests__/setup/db-env.ts` loads `.env.test` in each worker (globalSetup runs in a different process, so its env doesn't reach test files): `import { config } from 'dotenv'; config({ path: '.env.test', override: true, quiet: true });`
   - `fileParallelism: false` — files share one database, so run them one at a time to avoid tests wiping each other's data.
   - `vi.mock('server-only', () => ({}))` in tests that import `queries.ts` (or `resolve.alias` in this project: `{ 'server-only': fileURLToPath(new URL('./__tests__/setup/empty.ts', import.meta.url)) }`).

5. **Script** in `package.json`: `"test:db": "vitest run --project db"`. Then `pnpm test:db` with the test `prisma dev` running.

## Writing the tests: factories, cleanup, transactions

**Real prisma client**: import `prisma` from `@/lib/prisma` (it reads `DATABASE_URL` from `.env.test`). Disconnect in `afterAll(() => prisma.$disconnect())`.

**Clean state per test** — truncate the domain tables in `beforeEach`, children first or with `CASCADE`:
```ts
async function resetDatabase() {
	await prisma.$executeRawUnsafe(
		'TRUNCATE TABLE "prediction", "league_member", "league", "fixture_event", "fixture", "season", "session", "account", "user" CASCADE',
	);
}
```
Table names are the `@@map` names from `prisma/schema.prisma`. Put this helper in `__tests__/helpers/db.ts`.

**Factories** with minimal required fields and unique values (a counter), returning the created row:
```ts
let sequence = 0;
const next = () => ++sequence;

export async function createUser(overrides: Partial<Prisma.UserCreateInput> = {}) {
	const n = next();
	return prisma.user.create({
		data: { id: `user-${n}`, name: `Gracz ${n}`, email: `gracz${n}@test.local`, ...overrides },
	});
}

export async function createSeason(overrides = {}) {
	const n = next();
	return prisma.season.create({
		data: {
			apiId: n, year: 2000 + n, currentMatchday: 1,
			startDate: new Date('2026-08-01T00:00:00Z'), endDate: new Date('2027-05-31T00:00:00Z'),
			...overrides,
		},
	});
}

export async function createFixture(seasonId: string, overrides: Partial<Prisma.FixtureUncheckedCreateInput> = {}) {
	const n = next();
	return prisma.fixture.create({
		data: {
			apiId: n, seasonId, round: 1, kickoff: new Date('2026-08-15T18:00:00Z'),
			homeTeam: 'Legia Warszawa', homeTeamLogo: '', awayTeam: 'Lech Poznań', awayTeamLogo: '',
			...overrides,
		},
	});
}

export async function createPrediction(userId: string, fixtureId: string, score: { homeScore: number; awayScore: number }, points: number | null = null) {
	return prisma.prediction.create({ data: { userId, fixtureId, ...score, points } });
}
```
`User.id` has no default (better-auth generates it), so the factory sets one. Import `Prisma` types from `@/app/generated/prisma/client`.

**Functions that take a transaction client** (`syncPredictionPoints(tx, ids)`): call them inside `prisma.$transaction(async (tx) => …)` like production does, then read results with the normal client after it commits.

**Time-dependent queries** (`getCurrentSeasonRound(now)`, anything with `now = new Date()`): pass `now` explicitly; create fixtures relative to it.

**Assertions**: read back from the DB (`prisma.prediction.findMany({ orderBy: … })`) and compare plain values; use `POINTS` constants.

## Candidates and what to check

### `lib/predictions/score-fixtures.ts` → `syncPredictionPoints`
- empty `fixtureIds` → returns 0, no queries needed.
- `FINISHED` fixture: exact / outcome / miss predictions get `POINTS.EXACT` / `POINTS.OUTCOME` / `POINTS.MISS`; return value = number of predictions updated.
- re-sync after a score correction (fixture result changed) → points recalculated.
- fixture moved back from `FINISHED` (e.g. to `LIVE`/`POSTPONED`) → existing points reset to `null`.
- predictions of fixtures **not** in `fixtureIds` are untouched.
- `FINISHED` but scores `null` → points stay `null`.

### `lib/football-api/sync-fixtures.ts` → `syncFixtures`
Mock only the HTTP part (`vi.mock('@/lib/football-api/client')` → `fetchSeasonFixtures` returns built matches), keep the DB real: new fixtures inserted; unchanged fixtures not counted as `updated`; changed score → fixture updated and its predictions scored; previously finished fixture with unscored predictions picked up (`pendingFixtures`); season upserted by year.

### `lib/ranking/queries.ts` (`$queryRaw`)
The SQL duplicates scoring knowledge (`POINTS.EXACT` in `FILTER`), so this is where integration tests pay off most: total points = sum of `points`; exact-hit count; tie-break order; users without predictions (included or not — check the query); `null` points ignored; league ranking counts only rounds `>= joinedRound` for each member.

### `lib/leagues/queries.ts`
`countCreatedLeagues` per user and season; membership lists; `getCurrentSeasonRound` with fixtures around `now`.

## Example: `syncPredictionPoints`

```ts
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { POINTS } from '@/lib/predictions/scoring';
import { syncPredictionPoints } from '@/lib/predictions/score-fixtures';
import { prisma } from '@/lib/prisma';

import { resetDatabase } from '@/__tests__/helpers/db';
import { createFixture, createPrediction, createSeason, createUser } from '@/__tests__/helpers/factories';

describe('syncPredictionPoints', () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	afterAll(async () => {
		await prisma.$disconnect();
	});

	it('scores every prediction of a finished fixture', async () => {
		const season = await createSeason();
		const fixture = await createFixture(season.id, { status: 'FINISHED', homeScore: 2, awayScore: 1 });
		const [exact, outcome, miss] = await Promise.all([createUser(), createUser(), createUser()]);
		await createPrediction(exact.id, fixture.id, { homeScore: 2, awayScore: 1 });
		await createPrediction(outcome.id, fixture.id, { homeScore: 1, awayScore: 0 });
		await createPrediction(miss.id, fixture.id, { homeScore: 0, awayScore: 0 });

		const scored = await prisma.$transaction((tx) => syncPredictionPoints(tx, [fixture.id]));

		const points = await prisma.prediction.findMany({ select: { userId: true, points: true } });
		expect(scored).toBe(3);
		expect(points).toEqual(
			expect.arrayContaining([
				{ userId: exact.id, points: POINTS.EXACT },
				{ userId: outcome.id, points: POINTS.OUTCOME },
				{ userId: miss.id, points: POINTS.MISS },
			]),
		);
	});

	it('clears points when a fixture is no longer finished', async () => {
		const season = await createSeason();
		const fixture = await createFixture(season.id, { status: 'POSTPONED' });
		const user = await createUser();
		await createPrediction(user.id, fixture.id, { homeScore: 1, awayScore: 1 }, POINTS.EXACT);

		await prisma.$transaction((tx) => syncPredictionPoints(tx, [fixture.id]));

		const prediction = await prisma.prediction.findFirstOrThrow();
		expect(prediction.points).toBeNull();
	});
});
```

The `@/__tests__/...` import works because `@/*` maps to the repo root.
