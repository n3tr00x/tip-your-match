import { describe, expect, it } from 'vitest';

import { getMatchOutcome, type MatchOutcome } from '@/lib/match-outcome';

describe('getMatchOutcome', () => {
	describe('when the score is incomplete', () => {
		it.each([
			{ homeScore: null, awayScore: 1 },
			{ homeScore: 2, awayScore: null },
			{ homeScore: null, awayScore: null },
		])('returns null for $homeScore:$awayScore', (score) => {
			expect(getMatchOutcome(score)).toBeNull();
		});
	});

	describe('when the score is complete', () => {
		const cases: { homeScore: number; awayScore: number; expected: MatchOutcome }[] = [
			{ homeScore: 2, awayScore: 1, expected: 'home' },
			{ homeScore: 10, awayScore: 9, expected: 'home' },
			{ homeScore: 1, awayScore: 0, expected: 'home' },
			{ homeScore: 0, awayScore: 3, expected: 'away' },
			{ homeScore: 1, awayScore: 2, expected: 'away' },
			{ homeScore: 1, awayScore: 1, expected: 'draw' },
			{ homeScore: 0, awayScore: 0, expected: 'draw' },
		];

		it.each(cases)(
			'returns "$expected" for $homeScore:$awayScore',
			({ homeScore, awayScore, expected }) => {
				expect(getMatchOutcome({ homeScore, awayScore })).toBe(expected);
			},
		);
	});
});
