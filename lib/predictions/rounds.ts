import type { Fixture } from '@/app/generated/prisma/client';

import { isFixtureOpenForPrediction } from '@/lib/predictions/rules';
import { createOnScheduleCheck, DAY_IN_MS, type Round } from '@/lib/schedule/rounds';

const HORIZON_IN_MS = 7 * DAY_IN_MS;

export type PredictableFixtures = {
	round: Round | undefined;
	moved: Fixture[];
	awaitingDate: Fixture[];
};

function isAwaitingDate(fixture: Pick<Fixture, 'status'>) {
	return fixture.status === 'POSTPONED';
}

export function getPredictableFixtures(
	fixtures: Fixture[],
	currentRound: number | undefined,
	now = new Date(),
): PredictableFixtures {
	if (currentRound === undefined) {
		return { round: undefined, moved: [], awaitingDate: [] };
	}

	const horizon = now.getTime() + HORIZON_IN_MS;
	const isOnSchedule = createOnScheduleCheck(fixtures);
	const roundFixtures = fixtures.filter(
		(fixture) =>
			fixture.round === currentRound && isOnSchedule(fixture) && !isAwaitingDate(fixture),
	);

	return {
		round: roundFixtures.length > 0 ? { round: currentRound, fixtures: roundFixtures } : undefined,
		moved: fixtures.filter(
			(fixture) =>
				isFixtureOpenForPrediction(fixture, now) &&
				fixture.kickoff.getTime() <= horizon &&
				(fixture.round < currentRound || !isOnSchedule(fixture)),
		),
		awaitingDate: fixtures.filter(
			(fixture) => fixture.round <= currentRound && isAwaitingDate(fixture),
		),
	};
}
