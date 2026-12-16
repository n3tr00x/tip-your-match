import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { updateProfile } from '@/lib/actions/profile';
import { PROFILE_LIMITS } from '@/lib/profile/rules';
import { successProfileToast } from '@/lib/toasts/profile';

import { ProfileForm } from '@/components/profile/profile-form';

vi.mock('@/lib/actions/profile', () => ({ updateProfile: vi.fn() }));
vi.mock('@/lib/toasts/profile', () => ({ successProfileToast: vi.fn() }));

function renderForm() {
	const handlers = { onCancel: vi.fn(), onSaved: vi.fn() };

	render(<ProfileForm name="Janek" bio="Kibic" {...handlers} />);

	return handlers;
}

describe('ProfileForm', () => {
	it('prefills the saved values and links hints to the inputs', () => {
		renderForm();

		const name = screen.getByLabelText('Nazwa wyświetlana');

		expect(name).toHaveValue('Janek');
		expect(name).toHaveAccessibleDescription('Widoczna w rankingach i ligach.');
		expect(screen.getByLabelText('O mnie')).toHaveValue('Kibic');
	});

	it('updates the bio character counter while typing', async () => {
		const user = userEvent.setup();
		renderForm();

		const bio = screen.getByLabelText('O mnie');

		expect(bio).toHaveAccessibleDescription(`5/${PROFILE_LIMITS.BIO_MAX}`);

		await user.type(bio, '!!');

		expect(bio).toHaveAccessibleDescription(`7/${PROFILE_LIMITS.BIO_MAX}`);
	});

	it('calls onCancel', async () => {
		const user = userEvent.setup();
		const { onCancel } = renderForm();

		await user.click(screen.getByRole('button', { name: 'Anuluj' }));

		expect(onCancel).toHaveBeenCalledOnce();
		expect(updateProfile).not.toHaveBeenCalled();
	});

	it('saves the profile, shows a toast and calls onSaved', async () => {
		const user = userEvent.setup();
		vi.mocked(updateProfile).mockResolvedValue({ success: true });
		const { onSaved } = renderForm();

		const name = screen.getByLabelText('Nazwa wyświetlana');
		await user.clear(name);
		await user.type(name, 'Janusz');
		await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));

		await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
		expect(successProfileToast).toHaveBeenCalledOnce();
		expect(Object.fromEntries(vi.mocked(updateProfile).mock.calls[0][1])).toEqual({
			name: 'Janusz',
			bio: 'Kibic',
		});
	});

	it('shows errors returned by the action and stays open', async () => {
		const user = userEvent.setup();
		vi.mocked(updateProfile).mockResolvedValue({
			success: false,
			errors: ['Nazwa musi mieć co najmniej 2 znaki'],
		});
		const { onSaved } = renderForm();

		await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Nazwa musi mieć co najmniej 2 znaki',
		);
		expect(onSaved).not.toHaveBeenCalled();
		expect(successProfileToast).not.toHaveBeenCalled();
	});
});
