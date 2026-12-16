import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchSeasonFixtures } from '@/lib/football-api/client';

describe('fetchSeasonFixtures', () => {
	beforeEach(() => {
		vi.stubEnv('FOOTBALL_API_BASE_URL', 'https://api.example.com/v4');
		vi.stubEnv('FOOTBALL_API_KEY', 'secret-key');
		vi.stubEnv('FOOTBALL_API_COMPETITION_ID', '2021');
	});

	it('requests the season matches with the API key and returns the JSON body', async () => {
		const body = { matches: [] };
		const fetchMock = vi.fn(async () => Response.json(body));
		vi.stubGlobal('fetch', fetchMock);

		await expect(fetchSeasonFixtures(2026)).resolves.toEqual(body);

		expect(fetchMock).toHaveBeenCalledWith(
			'https://api.example.com/v4/competitions/2021/matches?season=2026',
			expect.objectContaining({
				headers: { 'X-Auth-Token': 'secret-key' },
				signal: expect.any(AbortSignal),
			}),
		);
	});

	it('throws when the API responds with an error status', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 429, statusText: 'Too Many Requests' })),
		);

		await expect(fetchSeasonFixtures(2026)).rejects.toThrow(
			'Failed to fetch season fixtures: Too Many Requests',
		);
	});

	it('throws before fetching when configuration is missing', async () => {
		vi.stubEnv('FOOTBALL_API_KEY', undefined);
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);

		await expect(fetchSeasonFixtures(2026)).rejects.toThrow('FOOTBALL_API_KEY');
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
