import { redirect } from 'next/navigation';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Prisma } from '@/app/generated/prisma/client';

import { createLeague, joinLeague, leaveLeague } from '@/lib/actions/leagues';
import { countCreatedLeagues, getCurrentSeasonRound } from '@/lib/leagues/queries';
import { CODE_LENGTH, LEAGUE_LIMITS } from '@/lib/leagues/rules';
import { prisma } from '@/lib/prisma';
import { requireSession } from '@/lib/session';

import { createFormData } from '@/__tests__/helpers/form-data';

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/session', () => ({ requireSession: vi.fn() }));
vi.mock('@/lib/leagues/queries', () => ({
	getCurrentSeasonRound: vi.fn(),
	countCreatedLeagues: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
	prisma: {
		league: { create: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn() },
		leagueMember: { create: vi.fn(), deleteMany: vi.fn() },
	},
}));

const USER_ID = 'user-1';
const CURRENT = { seasonId: 'season-1', round: 7 };
const UNEXPECTED_ERROR = 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie później.';
const initialState = { success: false };

function uniqueConstraintError() {
	return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
		code: 'P2002',
		clientVersion: 'test',
	});
}

beforeEach(() => {
	vi.mocked(requireSession).mockResolvedValue({ user: { id: USER_ID } } as never);
	vi.mocked(getCurrentSeasonRound).mockResolvedValue(CURRENT as never);
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('createLeague', () => {
	const submit = (name: string) => createLeague(initialState, createFormData({ name }));

	beforeEach(() => {
		vi.mocked(countCreatedLeagues).mockResolvedValue(0);
		vi.mocked(prisma.league.create).mockResolvedValue({ id: 'league-1' } as never);
	});

	it('creates a league with the creator as a member from the current round and redirects', async () => {
		await submit('  Liga Biurowa  ');

		expect(prisma.league.create).toHaveBeenCalledWith({
			data: {
				name: 'Liga Biurowa',
				code: expect.stringMatching(new RegExp(`^[A-Z2-9]{${CODE_LENGTH}}$`)),
				adminId: USER_ID,
				seasonId: CURRENT.seasonId,
				members: { create: { userId: USER_ID, joinedRound: CURRENT.round } },
			},
			select: { id: true },
		});
		expect(redirect).toHaveBeenCalledWith('/leagues/league-1');
	});

	it.each([
		['too short', 'ab', 'Nazwa ligi musi mieć co najmniej 3 znaki'],
		['only whitespace', '     ', 'Nazwa ligi musi mieć co najmniej 3 znaki'],
		['too long', 'x'.repeat(41), 'Nazwa ligi nie może mieć więcej niż 40 znaków'],
	])('rejects a name that is %s', async (_, name, error) => {
		await expect(submit(name)).resolves.toEqual({ success: false, errors: [error], value: name });
		expect(prisma.league.create).not.toHaveBeenCalled();
	});

	it('fails when the season is not available yet', async () => {
		vi.mocked(getCurrentSeasonRound).mockResolvedValue(null as never);

		await expect(submit('Liga')).resolves.toMatchObject({
			errors: ['Sezon nie jest jeszcze dostępny. Spróbuj ponownie później.'],
		});
	});

	it('enforces the per-season league limit', async () => {
		vi.mocked(countCreatedLeagues).mockResolvedValue(LEAGUE_LIMITS.MAX_CREATED);

		await expect(submit('Liga')).resolves.toMatchObject({
			errors: [`Możesz utworzyć maksymalnie ${LEAGUE_LIMITS.MAX_CREATED} lig w sezonie.`],
		});
		expect(countCreatedLeagues).toHaveBeenCalledWith(USER_ID, CURRENT.seasonId);
		expect(prisma.league.create).not.toHaveBeenCalled();
	});

	it('retries with a new code when the generated code is taken', async () => {
		vi.mocked(prisma.league.create)
			.mockRejectedValueOnce(uniqueConstraintError())
			.mockResolvedValueOnce({ id: 'league-2' } as never);

		await submit('Liga');

		expect(prisma.league.create).toHaveBeenCalledTimes(2);
		expect(redirect).toHaveBeenCalledWith('/leagues/league-2');
	});

	it('gives up after 3 code collisions', async () => {
		vi.mocked(prisma.league.create).mockRejectedValue(uniqueConstraintError());

		await expect(submit('Liga')).resolves.toMatchObject({ errors: [UNEXPECTED_ERROR] });
		expect(prisma.league.create).toHaveBeenCalledTimes(3);
		expect(redirect).not.toHaveBeenCalled();
	});

	it('does not retry other database errors', async () => {
		vi.mocked(prisma.league.create).mockRejectedValue(new Error('connection lost'));

		await expect(submit('Liga')).resolves.toMatchObject({ errors: [UNEXPECTED_ERROR] });
		expect(prisma.league.create).toHaveBeenCalledTimes(1);
	});
});

describe('joinLeague', () => {
	const submit = (code: string) => joinLeague(initialState, createFormData({ code }));

	const league = (overrides = {}) => ({
		id: 'league-1',
		seasonId: CURRENT.seasonId,
		_count: { members: 3 },
		members: [],
		...overrides,
	});

	beforeEach(() => {
		vi.mocked(prisma.league.findUnique).mockResolvedValue(league() as never);
	});

	it('normalizes the code, joins from the current round and redirects', async () => {
		await submit(' abc 234 ');

		expect(prisma.league.findUnique).toHaveBeenCalledWith(
			expect.objectContaining({ where: { code: 'ABC234' } }),
		);
		expect(prisma.leagueMember.create).toHaveBeenCalledWith({
			data: { leagueId: 'league-1', userId: USER_ID, joinedRound: CURRENT.round },
		});
		expect(redirect).toHaveBeenCalledWith('/leagues/league-1');
	});

	it('rejects a code with the wrong length', async () => {
		await expect(submit('ABC')).resolves.toEqual({
			success: false,
			errors: [`Kod ligi składa się z ${CODE_LENGTH} znaków`],
			value: 'ABC',
		});
		expect(prisma.league.findUnique).not.toHaveBeenCalled();
	});

	it.each([
		['the league does not exist', null, 'Nie znaleziono ligi o podanym kodzie'],
		[
			'the user is already a member',
			league({ members: [{ id: 'm1' }] }),
			'Już należysz do tej ligi',
		],
		[
			'the league belongs to another season',
			league({ seasonId: 'season-0' }),
			'Ta liga dotyczy zakończonego sezonu',
		],
		[
			'the league is full',
			league({ _count: { members: LEAGUE_LIMITS.MAX_MEMBERS } }),
			`Liga osiągnęła limit ${LEAGUE_LIMITS.MAX_MEMBERS} członków`,
		],
	])('fails when %s', async (_, found, error) => {
		vi.mocked(prisma.league.findUnique).mockResolvedValue(found as never);

		await expect(submit('ABC234')).resolves.toEqual({
			success: false,
			errors: [error],
			value: 'ABC234',
		});
		expect(prisma.leagueMember.create).not.toHaveBeenCalled();
		expect(redirect).not.toHaveBeenCalled();
	});

	it('treats a concurrent duplicate membership (P2002) as already joined', async () => {
		vi.mocked(prisma.leagueMember.create).mockRejectedValue(uniqueConstraintError());

		await expect(submit('ABC234')).resolves.toMatchObject({ errors: ['Już należysz do tej ligi'] });
	});

	it('returns a generic error for other failures', async () => {
		vi.mocked(prisma.leagueMember.create).mockRejectedValue(new Error('connection lost'));

		await expect(submit('ABC234')).resolves.toMatchObject({ errors: [UNEXPECTED_ERROR] });
	});
});

describe('leaveLeague', () => {
	const submit = (leagueId: string) => leaveLeague(initialState, createFormData({ leagueId }));

	it('deletes the whole league when the admin leaves', async () => {
		vi.mocked(prisma.league.deleteMany).mockResolvedValue({ count: 1 });

		await submit('league-1');

		expect(prisma.league.deleteMany).toHaveBeenCalledWith({
			where: { id: 'league-1', adminId: USER_ID },
		});
		expect(prisma.leagueMember.deleteMany).not.toHaveBeenCalled();
		expect(redirect).toHaveBeenCalledWith('/leagues');
	});

	it('removes only the membership of a regular member', async () => {
		vi.mocked(prisma.league.deleteMany).mockResolvedValue({ count: 0 });
		vi.mocked(prisma.leagueMember.deleteMany).mockResolvedValue({ count: 1 });

		await submit('league-1');

		expect(prisma.leagueMember.deleteMany).toHaveBeenCalledWith({
			where: { leagueId: 'league-1', userId: USER_ID },
		});
		expect(redirect).toHaveBeenCalledWith('/leagues');
	});

	it('fails for a user who is not a member', async () => {
		vi.mocked(prisma.league.deleteMany).mockResolvedValue({ count: 0 });
		vi.mocked(prisma.leagueMember.deleteMany).mockResolvedValue({ count: 0 });

		await expect(submit('league-1')).resolves.toEqual({
			success: false,
			errors: ['Nie należysz do tej ligi'],
		});
		expect(redirect).not.toHaveBeenCalled();
	});

	it('rejects a missing league id', async () => {
		await expect(leaveLeague(initialState, new FormData())).resolves.toEqual({
			success: false,
			errors: ['Nieprawidłowa liga'],
		});
	});

	it('returns a generic error when the database fails', async () => {
		vi.mocked(prisma.league.deleteMany).mockRejectedValue(new Error('connection lost'));

		await expect(submit('league-1')).resolves.toEqual({
			success: false,
			errors: [UNEXPECTED_ERROR],
		});
	});
});
