import { refresh } from 'next/cache';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { savePrediction } from '@/lib/actions/predictions';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/session';

import { createFormData } from '@/__tests__/helpers/form-data';

vi.mock('next/cache', () => ({ refresh: vi.fn() }));
vi.mock('@/lib/session', () => ({ requireSession: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
	prisma: {
		fixture: { findUnique: vi.fn() },
		prediction: { upsert: vi.fn() },
	},
}));

const USER_ID = 'user-1';
const NOW = new Date('2026-08-15T12:00:00Z');
const OPEN_FIXTURE = { kickoff: new Date('2026-08-15T15:00:00Z'), status: 'SCHEDULED' };
const initialState = { success: false };

function submit(homeScore: string, awayScore: string, fixtureId = 'fixture-1') {
	return savePrediction(initialState, createFormData({ fixtureId, homeScore, awayScore }));
}

describe('savePrediction', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
		vi.mocked(requireSession).mockResolvedValue({ user: { id: USER_ID } } as never);
		vi.mocked(prisma.fixture.findUnique).mockResolvedValue(OPEN_FIXTURE as never);
		return () => vi.useRealTimers();
	});

	it('saves (upserts) a valid prediction and refreshes the page', async () => {
		const state = await submit(' 2 ', '1');

		expect(prisma.prediction.upsert).toHaveBeenCalledWith({
			where: { userId_fixtureId: { userId: USER_ID, fixtureId: 'fixture-1' } },
			create: { userId: USER_ID, fixtureId: 'fixture-1', homeScore: 2, awayScore: 1 },
			update: { homeScore: 2, awayScore: 1 },
		});
		expect(refresh).toHaveBeenCalled();
		expect(state).toEqual({ success: true, values: { homeScore: ' 2 ', awayScore: '1' } });
	});

	it('requires a session before doing anything', async () => {
		vi.mocked(requireSession).mockRejectedValue(new Error('NEXT_REDIRECT'));

		await expect(submit('1', '0')).rejects.toThrow('NEXT_REDIRECT');
		expect(prisma.fixture.findUnique).not.toHaveBeenCalled();
	});

	it.each([
		['an empty score', '', '1', 'Podaj wynik obu drużyn'],
		['a negative score', '-1', '1', 'Wynik musi być liczbą całkowitą od 0 do 20'],
		['a score above 20', '21', '1', 'Wynik musi być liczbą całkowitą od 0 do 20'],
		['a fractional score', '1.5', '1', 'Wynik musi być liczbą całkowitą od 0 do 20'],
		['a non-numeric score', 'abc', '1', 'Wynik musi być liczbą całkowitą od 0 do 20'],
	])('rejects %s and keeps the entered values', async (_, homeScore, awayScore, error) => {
		const state = await submit(homeScore, awayScore);

		expect(state).toEqual({ success: false, errors: [error], values: { homeScore, awayScore } });
		expect(prisma.prediction.upsert).not.toHaveBeenCalled();
	});

	it('reports the same error only once when both scores are invalid', async () => {
		const state = await submit('99', '-3');

		expect(state.errors).toEqual(['Wynik musi być liczbą całkowitą od 0 do 20']);
	});

	it('accepts the boundary scores 0 and 20', async () => {
		await expect(submit('0', '20')).resolves.toMatchObject({ success: true });
	});

	it('rejects an unknown fixture', async () => {
		vi.mocked(prisma.fixture.findUnique).mockResolvedValue(null);

		await expect(submit('1', '0')).resolves.toMatchObject({
			success: false,
			errors: ['Nie znaleziono meczu'],
		});
		expect(prisma.prediction.upsert).not.toHaveBeenCalled();
	});

	it('rejects a prediction after the lock deadline (checked on the server)', async () => {
		vi.setSystemTime(new Date('2026-08-15T14:56:00Z'));

		await expect(submit('1', '0')).resolves.toMatchObject({
			success: false,
			errors: ['Typowanie na ten mecz jest już zamknięte'],
		});
		expect(prisma.prediction.upsert).not.toHaveBeenCalled();
	});

	it('rejects a prediction for a fixture that is no longer scheduled', async () => {
		vi.mocked(prisma.fixture.findUnique).mockResolvedValue({
			...OPEN_FIXTURE,
			status: 'POSTPONED',
		} as never);

		await expect(submit('1', '0')).resolves.toMatchObject({
			errors: ['Typowanie na ten mecz jest już zamknięte'],
		});
	});

	it('returns a generic error when the database fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(prisma.prediction.upsert).mockRejectedValue(new Error('connection lost'));

		await expect(submit('1', '0')).resolves.toEqual({
			success: false,
			errors: ['Wystąpił nieoczekiwany błąd. Spróbuj ponownie później.'],
			values: { homeScore: '1', awayScore: '0' },
		});
		expect(refresh).not.toHaveBeenCalled();
	});
});
