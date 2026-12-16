import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchSeasonFixtures } from '@/lib/football-api/client';
import { mapMatchToFixtureData } from '@/lib/football-api/mappers';
import { syncFixtures } from '@/lib/football-api/sync-fixtures';
import { syncPredictionPoints } from '@/lib/predictions/score-fixtures';

import { createMatch } from '@/__tests__/helpers/football-api';

const tx = vi.hoisted(() => ({
	season: { upsert: vi.fn() },
	fixture: { findMany: vi.fn(), upsert: vi.fn() },
}));

vi.mock('@/lib/prisma', () => ({
	prisma: {
		$transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
	},
}));
vi.mock('@/lib/football-api/client', () => ({ fetchSeasonFixtures: vi.fn() }));
vi.mock('@/lib/predictions/score-fixtures', () => ({ syncPredictionPoints: vi.fn() }));

const SEASON_ID = 'season-1';

function existingFrom(match: ReturnType<typeof createMatch>) {
	const { apiId, round, kickoff, status, homeTeam, awayTeam, homeTeamLogo, awayTeamLogo } =
		mapMatchToFixtureData(match, SEASON_ID);

	return {
		apiId,
		round,
		kickoff,
		status,
		homeTeam,
		awayTeam,
		homeTeamLogo,
		awayTeamLogo,
		homeScore: match.score.fullTime.home,
		awayScore: match.score.fullTime.away,
	};
}

describe('syncFixtures', () => {
	beforeEach(() => {
		vi.stubEnv('FOOTBALL_API_SEASON', '2026');
		tx.season.upsert.mockResolvedValue({ id: SEASON_ID });
		tx.fixture.upsert.mockImplementation(async ({ where }: { where: { apiId: number } }) => ({
			id: `db-${where.apiId}`,
		}));
		vi.mocked(syncPredictionPoints).mockResolvedValue(0);
	});

	it('throws when the API returns no matches', async () => {
		vi.mocked(fetchSeasonFixtures).mockResolvedValue({ matches: [] } as never);

		await expect(syncFixtures()).rejects.toThrow('No matches returned for season 2026');
	});

	it('upserts the season from the API season data', async () => {
		const match = createMatch();
		vi.mocked(fetchSeasonFixtures).mockResolvedValue({ matches: [match] } as never);
		tx.fixture.findMany.mockResolvedValue([]);

		await syncFixtures();

		const seasonData = {
			apiId: match.season.id,
			year: 2026,
			startDate: new Date(match.season.startDate),
			endDate: new Date(match.season.endDate),
			currentMatchday: match.season.currentMatchday,
		};
		expect(fetchSeasonFixtures).toHaveBeenCalledWith(2026);
		expect(tx.season.upsert).toHaveBeenCalledWith({
			where: { year: 2026 },
			create: seasonData,
			update: seasonData,
		});
	});

	it('upserts only new or changed fixtures and scores them with pending ones', async () => {
		const unchanged = createMatch({ id: 1 });
		const changed = createMatch({
			id: 2,
			status: 'FINISHED',
			score: { fullTime: { home: 1, away: 0 }, halfTime: { home: 0, away: 0 } },
		});
		const created = createMatch({ id: 3 });

		vi.mocked(fetchSeasonFixtures).mockResolvedValue({
			matches: [unchanged, changed, created],
		} as never);
		tx.fixture.findMany
			// existing fixtures in DB; the changed one still has the old status and no score
			.mockResolvedValueOnce([existingFrom(unchanged), existingFrom(createMatch({ id: 2 }))])
			// finished fixtures with unscored predictions
			.mockResolvedValueOnce([{ id: 'db-2' }, { id: 'db-old' }]);
		vi.mocked(syncPredictionPoints).mockResolvedValue(5);

		const result = await syncFixtures();

		expect(tx.fixture.upsert).toHaveBeenCalledTimes(2);
		expect(tx.fixture.upsert.mock.calls.map(([args]) => args.where.apiId)).toEqual([2, 3]);
		expect(syncPredictionPoints).toHaveBeenCalledWith(tx, ['db-2', 'db-3', 'db-old']);
		expect(result).toEqual({ total: 3, updated: 2, scored: 5 });
	});

	it('treats a moved kickoff as a change', async () => {
		const match = createMatch({ id: 1, utcDate: '2026-08-16T18:00:00Z' });
		vi.mocked(fetchSeasonFixtures).mockResolvedValue({ matches: [match] } as never);
		tx.fixture.findMany
			.mockResolvedValueOnce([existingFrom(createMatch({ id: 1 }))])
			.mockResolvedValueOnce([]);

		const result = await syncFixtures();

		expect(result.updated).toBe(1);
	});
});
