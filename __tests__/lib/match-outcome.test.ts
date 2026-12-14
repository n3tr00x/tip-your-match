import { describe, expect, it } from 'vitest';

import { getMatchOutcome } from '@/lib/match-outcome';

describe('getMatchOutcome', () => {
	it('returns "home" when the home team scored more', () => {
		expect(getMatchOutcome({ homeScore: 2, awayScore: 1 })).toBe('home');
	});

	it('returns "away" when the away team scored more', () => {
		expect(getMatchOutcome({ homeScore: 0, awayScore: 3 })).toBe('away');
	});

	it('returns "draw" for equal scores, including 0:0', () => {
		expect(getMatchOutcome({ homeScore: 1, awayScore: 1 })).toBe('draw');
		expect(getMatchOutcome({ homeScore: 0, awayScore: 0 })).toBe('draw');
	});

	it('returns null when any score is missing', () => {
		expect(getMatchOutcome({ homeScore: null, awayScore: 1 })).toBeNull();
		expect(getMatchOutcome({ homeScore: 1, awayScore: null })).toBeNull();
		expect(getMatchOutcome({ homeScore: null, awayScore: null })).toBeNull();
	});
});
