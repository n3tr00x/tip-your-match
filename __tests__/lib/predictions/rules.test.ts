import { describe, expect, it } from 'vitest';

import { getPredictionDeadline, isFixtureOpenForPrediction } from '@/lib/predictions/rules';

const KICKOFF = new Date('2026-08-15T15:00:00Z');
const DEADLINE = new Date('2026-08-15T14:55:00Z');

describe('getPredictionDeadline', () => {
	it('locks predictions 5 minutes before kickoff', () => {
		expect(getPredictionDeadline(KICKOFF)).toEqual(DEADLINE);
	});

	it('does not mutate the kickoff date', () => {
		const kickoff = new Date(KICKOFF);

		getPredictionDeadline(kickoff);

		expect(kickoff).toEqual(KICKOFF);
	});
});

describe('isFixtureOpenForPrediction', () => {
	const scheduled = { kickoff: KICKOFF, status: 'SCHEDULED' as const };

	it('is open for a scheduled fixture before the deadline', () => {
		expect(isFixtureOpenForPrediction(scheduled, new Date('2026-08-15T14:54:59Z'))).toBe(true);
	});

	it('is closed exactly at the deadline', () => {
		expect(isFixtureOpenForPrediction(scheduled, DEADLINE)).toBe(false);
	});

	it('is closed after the deadline', () => {
		expect(isFixtureOpenForPrediction(scheduled, new Date('2026-08-15T14:58:00Z'))).toBe(false);
	});

	it.each(['LIVE', 'FINISHED', 'POSTPONED', 'CANCELLED'] as const)(
		'is closed for a %s fixture even long before kickoff',
		(status) => {
			expect(
				isFixtureOpenForPrediction({ kickoff: KICKOFF, status }, new Date('2026-08-01T00:00:00Z')),
			).toBe(false);
		},
	);
});
