import type { Fixture } from '@/app/generated/prisma/client';

import { isFixtureOpenForPrediction } from '@/lib/predictions/rules';

export const DAY_IN_MS = 24 * 60 * 60 * 1000;
const ROUND_WINDOW_IN_MS = 3 * DAY_IN_MS;

export type Round = {
	round: number;
	fixtures: Fixture[];
};

export type RoundState = 'finished' | 'current' | 'upcoming' | 'pending';

export function isPlayable(fixture: Pick<Fixture, 'status'>) {
	return fixture.status !== 'POSTPONED' && fixture.status !== 'CANCELLED';
}

export function groupFixturesByRound(fixtures: Fixture[]) {
	const fixturesByRound = new Map<number, Fixture[]>();

	for (const fixture of fixtures) {
		const roundFixtures = fixturesByRound.get(fixture.round);

		if (roundFixtures) {
			roundFixtures.push(fixture);
		} else {
			fixturesByRound.set(fixture.round, [fixture]);
		}
	}

	return Array.from(fixturesByRound, ([round, fixtures]) => ({
		round,
		fixtures,
	})).sort((a, b) => a.round - b.round);
}

function getMedianKickoff(fixtures: Fixture[]) {
	const kickoffs = fixtures
		.filter(isPlayable)
		.map((fixture) => fixture.kickoff.getTime())
		.sort((a, b) => a - b);

	return kickoffs.length > 0 ? kickoffs[Math.floor(kickoffs.length / 2)] : undefined;
}

// A fixture is "on schedule" when it is played within the window around its round's median kickoff;
// fixtures rescheduled further away (earlier or later) are treated as moved.
export function createOnScheduleCheck(fixtures: Fixture[]) {
	const medians = new Map(
		groupFixturesByRound(fixtures).map((round) => [round.round, getMedianKickoff(round.fixtures)]),
	);

	return (fixture: Pick<Fixture, 'round' | 'kickoff'>) => {
		const median = medians.get(fixture.round);

		return (
			median === undefined || Math.abs(fixture.kickoff.getTime() - median) <= ROUND_WINDOW_IN_MS
		);
	};
}

// The current round is the lowest round with an unfinished playable fixture played on schedule,
// so it moves on as soon as the round's last match ends and moved fixtures neither block nor skip it.
export function getCurrentRound(fixtures: Fixture[]): number | undefined {
	const isOnSchedule = createOnScheduleCheck(fixtures);
	const rounds = groupFixturesByRound(
		fixtures.filter((fixture) => isPlayable(fixture) && isOnSchedule(fixture)),
	);

	const firstOpenRound = rounds.find((round) =>
		round.fixtures.some((fixture) => fixture.status !== 'FINISHED'),
	);

	return firstOpenRound?.round ?? rounds.at(-1)?.round;
}

// The API's matchday lags behind finished rounds, so the computed round may move ahead of it;
// the API value still wins when the computed round gets stuck behind it (e.g. a stale fixture
// left as SCHEDULED/LIVE after sync). Math.max intentionally lets the API push the round ahead
// even when earlier on-schedule fixtures are still unfinished.
export function resolveCurrentRound(fixtures: Fixture[], currentMatchday: number | undefined) {
	const computedRound = getCurrentRound(fixtures);
	const isKnownRound =
		currentMatchday !== undefined && fixtures.some((fixture) => fixture.round === currentMatchday);

	if (!isKnownRound) {
		return computedRound;
	}

	return computedRound === undefined ? currentMatchday : Math.max(currentMatchday, computedRound);
}

export function isRoundCompleted(round: Round) {
	return round.fixtures.every(
		(fixture) => fixture.status === 'FINISHED' || fixture.status === 'CANCELLED',
	);
}

export function getRoundState(round: Round, currentRound: number | undefined): RoundState {
	if (currentRound === undefined) {
		return 'upcoming';
	}

	const difference = round.round - currentRound;

	if (difference > 0) {
		return 'upcoming';
	}

	if (difference === 0) {
		return 'current';
	}

	return isRoundCompleted(round) ? 'finished' : 'pending';
}

export function getRoundSummary(round: Round) {
	const totalFixtures = round.fixtures.length;
	const firstKickoff = round.fixtures[0].kickoff;
	const lastKickoff = round.fixtures[round.fixtures.length - 1].kickoff;
	const finishedCount = round.fixtures.filter((fixture) => fixture.status === 'FINISHED').length;

	return {
		totalFixtures,
		firstKickoff,
		finishedCount,
		lastKickoff,
	};
}

export function partitionRounds(rounds: Round[], currentRound?: number) {
	const activeRounds = rounds.filter((round) => getRoundState(round, currentRound) !== 'finished');
	const finishedRounds = rounds.filter(
		(round) => getRoundState(round, currentRound) === 'finished',
	);

	return {
		activeRounds,
		finishedRounds,
	};
}

export function getNextFixture(fixtures: Fixture[], now = new Date()) {
	return fixtures.find((fixture) => isFixtureOpenForPrediction(fixture, now));
}

export function getLastCompletedRound(fixtures: Fixture[]) {
	const completedRounds = groupFixturesByRound(fixtures).filter(
		(round) =>
			isRoundCompleted(round) && round.fixtures.some((fixture) => fixture.status === 'FINISHED'),
	);

	return completedRounds.at(-1)?.round;
}
