import { describe, expect, it, vi } from 'vitest';

import type { Prisma } from '@/app/generated/prisma/client';

import { syncPredictionPoints } from '@/lib/predictions/score-fixtures';
import { POINTS } from '@/lib/predictions/scoring';

type FinishedPrediction = {
	id: string;
	homeScore: number;
	awayScore: number;
	fixture: { homeScore: number | null; awayScore: number | null };
};

function createTx(finishedPredictions: FinishedPrediction[] = []) {
	const prediction = {
		updateMany: vi.fn(async (args: { where: { id?: { in: string[] } } }) => ({
			count: args.where.id?.in.length ?? 0,
		})),
		findMany: vi.fn(async () => finishedPredictions),
	};

	return {
		prediction,
		// Only the delegate used by syncPredictionPoints is implemented.
		tx: { prediction } as unknown as Prisma.TransactionClient,
	};
}

describe('syncPredictionPoints', () => {
	it('does nothing for an empty fixture list', async () => {
		const { tx, prediction } = createTx();

		await expect(syncPredictionPoints(tx, [])).resolves.toBe(0);
		expect(prediction.updateMany).not.toHaveBeenCalled();
		expect(prediction.findMany).not.toHaveBeenCalled();
	});

	it('first clears points of fixtures that are no longer finished', async () => {
		const { tx, prediction } = createTx();

		await syncPredictionPoints(tx, ['f1', 'f2']);

		expect(prediction.updateMany).toHaveBeenNthCalledWith(1, {
			where: {
				fixtureId: { in: ['f1', 'f2'] },
				fixture: { status: { not: 'FINISHED' } },
				points: { not: null },
			},
			data: { points: null },
		});
	});

	it('scores finished predictions with one update per points value', async () => {
		const result = { homeScore: 2, awayScore: 1 };
		const { tx, prediction } = createTx([
			{ id: 'exact-1', homeScore: 2, awayScore: 1, fixture: result },
			{ id: 'outcome-1', homeScore: 1, awayScore: 0, fixture: result },
			{ id: 'exact-2', homeScore: 2, awayScore: 1, fixture: result },
			{ id: 'miss-1', homeScore: 0, awayScore: 0, fixture: result },
		]);

		const scored = await syncPredictionPoints(tx, ['f1']);

		expect(scored).toBe(4);
		expect(prediction.updateMany).toHaveBeenCalledWith({
			where: { id: { in: ['exact-1', 'exact-2'] } },
			data: { points: POINTS.EXACT },
		});
		expect(prediction.updateMany).toHaveBeenCalledWith({
			where: { id: { in: ['outcome-1'] } },
			data: { points: POINTS.OUTCOME },
		});
		expect(prediction.updateMany).toHaveBeenCalledWith({
			where: { id: { in: ['miss-1'] } },
			data: { points: POINTS.MISS },
		});
		// 1 reset + 3 groups
		expect(prediction.updateMany).toHaveBeenCalledTimes(4);
	});

	it('skips predictions of finished fixtures without a final score', async () => {
		const { tx, prediction } = createTx([
			{ id: 'p1', homeScore: 1, awayScore: 0, fixture: { homeScore: null, awayScore: null } },
		]);

		await expect(syncPredictionPoints(tx, ['f1'])).resolves.toBe(0);
		expect(prediction.updateMany).toHaveBeenCalledTimes(1);
	});
});
