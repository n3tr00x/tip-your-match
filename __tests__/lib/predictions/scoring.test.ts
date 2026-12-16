import { describe, expect, it } from 'vitest';

import { calculatePoints, POINTS, sumScoredPoints } from '@/lib/predictions/scoring';

describe('calculatePoints', () => {
	it('awards EXACT points for the exact score', () => {
		expect(calculatePoints({ homeScore: 2, awayScore: 1 }, { homeScore: 2, awayScore: 1 })).toBe(
			POINTS.EXACT,
		);
	});

	it('awards EXACT points for an exact goalless draw', () => {
		expect(calculatePoints({ homeScore: 0, awayScore: 0 }, { homeScore: 0, awayScore: 0 })).toBe(
			POINTS.EXACT,
		);
	});

	it.each([
		{ case: 'home win', prediction: [3, 0], result: [1, 0] },
		{ case: 'away win', prediction: [0, 1], result: [2, 4] },
		{ case: 'draw', prediction: [1, 1], result: [2, 2] },
	])(
		'awards OUTCOME points for a correct $case with a different score',
		({ prediction, result }) => {
			expect(
				calculatePoints(
					{ homeScore: prediction[0], awayScore: prediction[1] },
					{ homeScore: result[0], awayScore: result[1] },
				),
			).toBe(POINTS.OUTCOME);
		},
	);

	it('awards MISS points for a wrong outcome', () => {
		expect(calculatePoints({ homeScore: 2, awayScore: 0 }, { homeScore: 0, awayScore: 2 })).toBe(
			POINTS.MISS,
		);
		expect(calculatePoints({ homeScore: 1, awayScore: 1 }, { homeScore: 1, awayScore: 0 })).toBe(
			POINTS.MISS,
		);
	});

	it('returns null when the result is not known yet', () => {
		expect(
			calculatePoints({ homeScore: 1, awayScore: 0 }, { homeScore: null, awayScore: null }),
		).toBeNull();
		expect(
			calculatePoints({ homeScore: 1, awayScore: 0 }, { homeScore: 1, awayScore: null }),
		).toBeNull();
	});
});

describe('sumScoredPoints', () => {
	it('returns null when nothing has been scored', () => {
		expect(sumScoredPoints([])).toBeNull();
		expect(sumScoredPoints([null, undefined, null])).toBeNull();
	});

	it('sums only scored values', () => {
		expect(sumScoredPoints([3, null, 1, undefined, 0])).toBe(4);
	});

	it('returns 0 (not null) when all scored predictions missed', () => {
		expect(sumScoredPoints([0, 0, null])).toBe(0);
	});
});
