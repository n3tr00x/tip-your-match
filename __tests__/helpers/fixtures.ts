import type { Fixture } from '@/app/generated/prisma/client';

let nextId = 1;

export function createFixture(overrides: Partial<Fixture> = {}): Fixture {
	const id = nextId++;

	return {
		id: `fixture-${id}`,
		apiId: id,
		seasonId: 'season-1',
		round: 1,
		kickoff: new Date('2026-08-15T15:00:00Z'),
		status: 'SCHEDULED',
		homeTeam: 'Home FC',
		awayTeam: 'Away FC',
		homeTeamLogo: 'https://example.com/home.png',
		awayTeamLogo: 'https://example.com/away.png',
		homeScore: null,
		awayScore: null,
		createdAt: new Date('2026-07-01T00:00:00Z'),
		updatedAt: new Date('2026-07-01T00:00:00Z'),
		...overrides,
	};
}
