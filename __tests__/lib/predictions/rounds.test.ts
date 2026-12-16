import { describe, expect, it } from 'vitest';

import { getPredictableFixtures } from '@/lib/predictions/rounds';

import { createFixture } from '@/__tests__/helpers/fixtures';

const NOW = new Date('2026-08-20T12:00:00Z');
const hoursFromNow = (hours: number) => new Date(NOW.getTime() + hours * 60 * 60 * 1000);

describe('getPredictableFixtures', () => {
	it('returns nothing without a current round', () => {
		expect(getPredictableFixtures([createFixture()], undefined, NOW)).toEqual({
			round: undefined,
			moved: [],
			awaitingDate: [],
		});
	});

	it('returns the fixtures of the current round', () => {
		const a = createFixture({ round: 2, kickoff: hoursFromNow(24) });
		const b = createFixture({ round: 2, kickoff: hoursFromNow(48) });
		const nextRound = createFixture({ round: 3, kickoff: hoursFromNow(24 * 8) });

		const result = getPredictableFixtures([a, b, nextRound], 2, NOW);

		expect(result.round).toEqual({ round: 2, fixtures: [a, b] });
		expect(result.moved).toEqual([]);
	});

	it('returns undefined round when the current round has no fixtures to show', () => {
		const postponed = createFixture({ round: 2, status: 'POSTPONED' });

		expect(getPredictableFixtures([postponed], 2, NOW).round).toBeUndefined();
	});

	it('moves postponed fixtures of current and past rounds to awaitingDate', () => {
		const past = createFixture({ round: 1, status: 'POSTPONED' });
		const current = createFixture({ round: 2, status: 'POSTPONED' });
		const future = createFixture({ round: 3, status: 'POSTPONED' });
		const regular = createFixture({ round: 2, kickoff: hoursFromNow(24) });

		const result = getPredictableFixtures([past, current, future, regular], 2, NOW);

		expect(result.awaitingDate).toEqual([past, current]);
		expect(result.round?.fixtures).toEqual([regular]);
	});

	it('lists open fixtures from earlier rounds (rescheduled) as moved', () => {
		const finished = createFixture({ round: 1, kickoff: hoursFromNow(-72), status: 'FINISHED' });
		const rescheduled = createFixture({ round: 1, kickoff: hoursFromNow(24) });
		const current = createFixture({ round: 2, kickoff: hoursFromNow(48) });

		const result = getPredictableFixtures([finished, rescheduled, current], 2, NOW);

		expect(result.moved).toEqual([rescheduled]);
	});

	it('takes a current-round fixture far from the round median out of the round', () => {
		const a = createFixture({ round: 2, kickoff: hoursFromNow(24) });
		const b = createFixture({ round: 2, kickoff: hoursFromNow(26) });
		const c = createFixture({ round: 2, kickoff: hoursFromNow(28) });
		const farAway = createFixture({ round: 2, kickoff: hoursFromNow(24 * 5) });

		const result = getPredictableFixtures([a, b, c, farAway], 2, NOW);

		expect(result.round?.fixtures).toEqual([a, b, c]);
		expect(result.moved).toEqual([farAway]);
	});

	it('skips moved fixtures beyond the 7-day horizon or already locked', () => {
		const tooFar = createFixture({ round: 1, kickoff: hoursFromNow(24 * 8) });
		const locked = createFixture({ round: 1, kickoff: hoursFromNow(-1) });
		const current = createFixture({ round: 2, kickoff: hoursFromNow(24) });

		expect(getPredictableFixtures([tooFar, locked, current], 2, NOW).moved).toEqual([]);
	});
});
