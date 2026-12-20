import { describe, expect, it } from 'vitest';

import type { FixtureStatus } from '@/app/generated/prisma/enums';

import {
	createOnScheduleCheck,
	getCurrentRound,
	getLastCompletedRound,
	getNextFixture,
	getRoundState,
	getRoundSummary,
	groupFixturesByRound,
	isPlayable,
	isRoundCompleted,
	partitionRounds,
	resolveCurrentRound,
	type Round,
} from '@/lib/schedule/rounds';

import { createFixture } from '@/__tests__/helpers/fixtures';

const NOW = new Date('2026-08-20T12:00:00Z');
const PAST = new Date('2026-08-10T15:00:00Z');
const FUTURE = new Date('2026-08-25T15:00:00Z');
const daysAfter = (date: Date, days: number) =>
	new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

function round(number: number, statuses: FixtureStatus[]): Round {
	return {
		round: number,
		fixtures: statuses.map((status) => createFixture({ round: number, status })),
	};
}

describe('isPlayable', () => {
	it.each([
		['SCHEDULED', true],
		['LIVE', true],
		['FINISHED', true],
		['POSTPONED', false],
		['CANCELLED', false],
	] as const)('%s → %s', (status, expected) => {
		expect(isPlayable({ status })).toBe(expected);
	});
});

describe('groupFixturesByRound', () => {
	it('groups fixtures by round, sorted ascending, keeping fixture order', () => {
		const a = createFixture({ round: 3 });
		const b = createFixture({ round: 1 });
		const c = createFixture({ round: 3 });

		expect(groupFixturesByRound([a, b, c])).toEqual([
			{ round: 1, fixtures: [b] },
			{ round: 3, fixtures: [a, c] },
		]);
	});

	it('returns an empty array for no fixtures', () => {
		expect(groupFixturesByRound([])).toEqual([]);
	});
});

describe('createOnScheduleCheck', () => {
	it('accepts fixtures within 3 days of the round median and rejects the rest', () => {
		const a = createFixture({ round: 1, kickoff: PAST });
		const b = createFixture({ round: 1, kickoff: PAST });
		const nextDay = createFixture({ round: 1, kickoff: daysAfter(PAST, 1) });
		const twoWeeksLater = createFixture({ round: 1, kickoff: daysAfter(PAST, 14) });

		const isOnSchedule = createOnScheduleCheck([a, b, nextDay, twoWeeksLater]);

		expect(isOnSchedule(a)).toBe(true);
		expect(isOnSchedule(nextDay)).toBe(true);
		expect(isOnSchedule(twoWeeksLater)).toBe(false);
	});
});

describe('getCurrentRound', () => {
	it('returns undefined when there are no playable fixtures', () => {
		expect(getCurrentRound([])).toBeUndefined();
		expect(getCurrentRound([createFixture({ status: 'POSTPONED' })])).toBeUndefined();
	});

	it('returns the lowest round when nothing has started yet', () => {
		const fixtures = [
			createFixture({ round: 2, kickoff: FUTURE }),
			createFixture({ round: 1, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(1);
	});

	it('returns the last started round while it is still in progress', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'LIVE' }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(1);
	});

	it('moves on to the next round once the last started round is finished', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(2);
	});

	it('stays on the last round when there is no next round', () => {
		const fixtures = [createFixture({ round: 38, kickoff: PAST, status: 'FINISHED' })];

		expect(getCurrentRound(fixtures)).toBe(38);
	});

	it('ignores postponed fixtures when deciding whether a round is finished', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'POSTPONED' }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(2);
	});

	it('does not wait for a fixture rescheduled far beyond its round', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: daysAfter(PAST, 14) }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(2);
	});

	it('waits for a fixture shifted within the round window', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: daysAfter(PAST, 1) }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(1);
	});

	it('does not jump ahead when a later round fixture is played early', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'LIVE' }),
			createFixture({ round: 4, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 4, kickoff: FUTURE }),
			createFixture({ round: 4, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(1);
	});

	it('does not wait for a fixture rescheduled earlier than its round window', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: daysAfter(PAST, -14) }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(2);
	});

	it('keeps the round open while a past-due fixture is still SCHEDULED or LIVE', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'LIVE' }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(getCurrentRound(fixtures)).toBe(1);
	});

	it('uses the later fixture as the median of a two-fixture round', () => {
		const fixtures = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: daysAfter(PAST, 5) }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		// The earlier fixture is more than 3 days from the upper median, so it drops out,
		// but the later one is on schedule and unfinished, so the round stays open.
		expect(getCurrentRound(fixtures)).toBe(1);
	});
});

describe('resolveCurrentRound', () => {
	const fixtures = [
		createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
		createFixture({ round: 2, kickoff: FUTURE }),
		createFixture({ round: 3, kickoff: daysAfter(FUTURE, 7) }),
	];

	it('moves past a stale API matchday once its round is finished', () => {
		expect(resolveCurrentRound(fixtures, 1)).toBe(2);
	});

	it('follows the API matchday when it is ahead of the computed round', () => {
		expect(resolveCurrentRound(fixtures, 3)).toBe(3);
	});

	it('lets the API matchday overtake a round held open by a stale fixture', () => {
		const stale = [
			createFixture({ round: 1, kickoff: PAST, status: 'FINISHED' }),
			createFixture({ round: 1, kickoff: PAST, status: 'SCHEDULED' }),
			createFixture({ round: 2, kickoff: FUTURE }),
		];

		expect(resolveCurrentRound(stale, undefined)).toBe(1);
		expect(resolveCurrentRound(stale, 2)).toBe(2);
	});

	it('keeps the API matchday when its round has no playable fixtures', () => {
		const postponed = [createFixture({ round: 2, status: 'POSTPONED' })];

		expect(resolveCurrentRound(postponed, 2)).toBe(2);
	});

	it('falls back to computing the round for an unknown or missing matchday', () => {
		expect(resolveCurrentRound(fixtures, 99)).toBe(2);
		expect(resolveCurrentRound(fixtures, undefined)).toBe(2);
	});
});

describe('isRoundCompleted', () => {
	it('is completed when every fixture is finished or cancelled', () => {
		expect(isRoundCompleted(round(1, ['FINISHED', 'CANCELLED']))).toBe(true);
	});

	it('is not completed with scheduled, live or postponed fixtures', () => {
		expect(isRoundCompleted(round(1, ['FINISHED', 'SCHEDULED']))).toBe(false);
		expect(isRoundCompleted(round(1, ['FINISHED', 'LIVE']))).toBe(false);
		expect(isRoundCompleted(round(1, ['FINISHED', 'POSTPONED']))).toBe(false);
	});
});

describe('getRoundState', () => {
	it('treats every round as upcoming without a current round', () => {
		expect(getRoundState(round(1, ['FINISHED']), undefined)).toBe('upcoming');
	});

	it('returns upcoming, current, finished or pending relative to the current round', () => {
		expect(getRoundState(round(5, ['SCHEDULED']), 4)).toBe('upcoming');
		expect(getRoundState(round(4, ['SCHEDULED']), 4)).toBe('current');
		expect(getRoundState(round(3, ['FINISHED']), 4)).toBe('finished');
		expect(getRoundState(round(3, ['FINISHED', 'POSTPONED']), 4)).toBe('pending');
	});
});

describe('getRoundSummary', () => {
	it('summarises kickoffs and finished count', () => {
		const first = createFixture({ kickoff: PAST, status: 'FINISHED' });
		const middle = createFixture({ kickoff: NOW, status: 'LIVE' });
		const last = createFixture({ kickoff: FUTURE });

		expect(getRoundSummary({ round: 1, fixtures: [first, middle, last] })).toEqual({
			totalFixtures: 3,
			firstKickoff: PAST,
			lastKickoff: FUTURE,
			finishedCount: 1,
		});
	});
});

describe('partitionRounds', () => {
	it('separates finished rounds from the rest', () => {
		const finished = round(1, ['FINISHED']);
		const pending = round(2, ['POSTPONED']);
		const current = round(3, ['SCHEDULED']);
		const upcoming = round(4, ['SCHEDULED']);

		expect(partitionRounds([finished, pending, current, upcoming], 3)).toEqual({
			activeRounds: [pending, current, upcoming],
			finishedRounds: [finished],
		});
	});
});

describe('getNextFixture', () => {
	it('returns the first fixture still open for predictions', () => {
		const started = createFixture({ kickoff: PAST, status: 'FINISHED' });
		const lockedSoon = createFixture({ kickoff: new Date('2026-08-20T12:03:00Z') });
		const open = createFixture({ kickoff: FUTURE });

		expect(getNextFixture([started, lockedSoon, open], NOW)).toBe(open);
	});

	it('returns undefined when nothing is open', () => {
		expect(getNextFixture([createFixture({ status: 'FINISHED' })], NOW)).toBeUndefined();
	});
});

describe('getLastCompletedRound', () => {
	it('returns the highest completed round with at least one finished fixture', () => {
		const fixtures = [
			...round(1, ['FINISHED', 'FINISHED']).fixtures,
			...round(2, ['FINISHED', 'CANCELLED']).fixtures,
			...round(3, ['CANCELLED']).fixtures,
			...round(4, ['FINISHED', 'SCHEDULED']).fixtures,
		];

		expect(getLastCompletedRound(fixtures)).toBe(2);
	});

	it('returns undefined when no round is completed', () => {
		expect(getLastCompletedRound(round(1, ['SCHEDULED']).fixtures)).toBeUndefined();
	});
});
