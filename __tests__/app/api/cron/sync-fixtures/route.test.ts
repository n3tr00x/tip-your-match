import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/cron/sync-fixtures/route';

import { syncFixtures } from '@/lib/football-api/sync-fixtures';

vi.mock('@/lib/football-api/sync-fixtures', () => ({ syncFixtures: vi.fn() }));

function request(authorization?: string) {
	return new NextRequest('http://localhost/api/cron/sync-fixtures', {
		headers: authorization ? { authorization } : {},
	});
}

describe('GET /api/cron/sync-fixtures', () => {
	beforeEach(() => {
		vi.stubEnv('CRON_SECRET', 'cron-secret');
		vi.spyOn(console, 'log').mockImplementation(() => {});
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it.each([
		['without an authorization header', undefined],
		['with a wrong secret', 'Bearer wrong'],
		['with the secret but without the Bearer scheme', 'cron-secret'],
	])('responds 401 %s', async (_, authorization) => {
		const response = await GET(request(authorization));

		expect(response.status).toBe(401);
		await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
		expect(syncFixtures).not.toHaveBeenCalled();
	});

	it('syncs fixtures and returns the summary', async () => {
		const summary = { total: 306, updated: 4, scored: 12 };
		vi.mocked(syncFixtures).mockResolvedValue(summary);

		const response = await GET(request('Bearer cron-secret'));

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toEqual(summary);
	});

	it('responds 500 when the sync fails', async () => {
		vi.mocked(syncFixtures).mockRejectedValue(new Error('API down'));

		const response = await GET(request('Bearer cron-secret'));

		expect(response.status).toBe(500);
		await expect(response.json()).resolves.toEqual({ error: 'Failed to sync fixtures' });
		expect(console.error).toHaveBeenCalled();
	});
});
