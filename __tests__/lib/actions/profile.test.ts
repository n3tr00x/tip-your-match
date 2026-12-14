import { refresh } from 'next/cache';

import { APIError } from 'better-auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { updateProfile } from '@/lib/actions/profile';
import { auth } from '@/lib/auth';
import { requireSession } from '@/lib/session';

import { createFormData } from '@/__tests__/helpers/form-data';

vi.mock('next/cache', () => ({ refresh: vi.fn() }));
vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers({ cookie: 'session' })) }));
vi.mock('@/lib/session', () => ({ requireSession: vi.fn() }));
vi.mock('@/lib/auth', () => ({ auth: { api: { updateUser: vi.fn() } } }));

const initialState = { success: false };
const submit = (name: string, bio: string) =>
	updateProfile(initialState, createFormData({ name, bio }));

describe('updateProfile', () => {
	beforeEach(() => {
		vi.mocked(requireSession).mockResolvedValue({ user: { id: 'user-1' } } as never);
	});

	it('updates the user with trimmed data and refreshes the page', async () => {
		await expect(submit(' Janek ', '')).resolves.toEqual({ success: true });

		expect(auth.api.updateUser).toHaveBeenCalledWith({
			body: { name: 'Janek', bio: null },
			headers: expect.any(Headers),
		});
		expect(refresh).toHaveBeenCalled();
	});

	it('returns validation messages without calling the API', async () => {
		await expect(submit('J', '')).resolves.toEqual({
			success: false,
			errors: ['Nazwa musi mieć co najmniej 2 znaki'],
		});
		expect(auth.api.updateUser).not.toHaveBeenCalled();
	});

	it('passes through better-auth API error messages', async () => {
		vi.mocked(auth.api.updateUser).mockRejectedValue(
			new APIError('BAD_REQUEST', { message: 'Nie można zmienić profilu' }),
		);

		await expect(submit('Janek', '')).resolves.toEqual({
			success: false,
			errors: ['Nie można zmienić profilu'],
		});
		expect(refresh).not.toHaveBeenCalled();
	});

	it('returns a generic error for unexpected failures', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(auth.api.updateUser).mockRejectedValue(new Error('boom'));

		await expect(submit('Janek', '')).resolves.toEqual({
			success: false,
			errors: ['Wystąpił nieoczekiwany błąd, spróbuj ponownie później.'],
		});
	});
});
