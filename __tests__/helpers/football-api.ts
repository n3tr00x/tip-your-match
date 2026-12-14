import type { FootballDataMatch } from '@/lib/football-api/types';

export const API_SEASON: FootballDataMatch['season'] = {
	id: 2026,
	startDate: '2026-07-18',
	endDate: '2027-05-23',
	currentMatchday: 3,
	winner: null,
};

export function createMatch(overrides: Partial<FootballDataMatch> = {}): FootballDataMatch {
	return {
		id: 501,
		utcDate: '2026-08-15T15:00:00Z',
		status: 'TIMED',
		matchday: 3,
		homeTeam: { name: 'Legia Warszawa', shortName: 'Legia', crest: 'https://crests/legia.png' },
		awayTeam: { name: 'Lech Poznań', shortName: 'Lech', crest: 'https://crests/lech.png' },
		score: {
			fullTime: { home: null, away: null },
			halfTime: { home: null, away: null },
		},
		season: API_SEASON,
		...overrides,
	};
}
