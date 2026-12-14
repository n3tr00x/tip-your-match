import { describe, expect, it } from 'vitest';

import { mapMatchToFixtureData } from '@/lib/football-api/mappers';
import type { FootballDataMatchStatus } from '@/lib/football-api/types';

import { createMatch } from '@/__tests__/helpers/football-api';

describe('mapMatchToFixtureData', () => {
	it('maps API match fields to fixture data', () => {
		const match = createMatch({
			score: { fullTime: { home: 2, away: 1 }, halfTime: { home: 1, away: 0 } },
		});

		expect(mapMatchToFixtureData(match, 'season-1')).toEqual({
			apiId: 501,
			seasonId: 'season-1',
			round: 3,
			kickoff: new Date('2026-08-15T15:00:00Z'),
			status: 'SCHEDULED',
			homeTeam: 'Legia Warszawa',
			awayTeam: 'Lech Poznań',
			homeTeamLogo: 'https://crests/legia.png',
			awayTeamLogo: 'https://crests/lech.png',
			homeScore: 2,
			awayScore: 1,
		});
	});

	it('keeps missing scores as null', () => {
		const fixture = mapMatchToFixtureData(createMatch(), 'season-1');

		expect(fixture.homeScore).toBeNull();
		expect(fixture.awayScore).toBeNull();
	});

	it.each([
		['SCHEDULED', 'SCHEDULED'],
		['TIMED', 'SCHEDULED'],
		['IN_PLAY', 'LIVE'],
		['PAUSED', 'LIVE'],
		['EXTRA_TIME', 'LIVE'],
		['PENALTY_SHOOTOUT', 'LIVE'],
		['FINISHED', 'FINISHED'],
		['AWARDED', 'FINISHED'],
		['POSTPONED', 'POSTPONED'],
		['SUSPENDED', 'POSTPONED'],
		['CANCELLED', 'CANCELLED'],
	] as const)('maps API status %s to %s', (apiStatus, status) => {
		expect(mapMatchToFixtureData(createMatch({ status: apiStatus }), 'season-1').status).toBe(
			status,
		);
	});

	it('throws on an unknown status', () => {
		// Simulates a status added to the API that the app does not know yet.
		const match = createMatch({ status: 'UNKNOWN' as FootballDataMatchStatus });

		expect(() => mapMatchToFixtureData(match, 'season-1')).toThrow('Unknown match status: UNKNOWN');
	});
});
