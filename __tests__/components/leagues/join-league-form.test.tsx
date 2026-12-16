import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { joinLeague } from '@/lib/actions/leagues';

import { JoinLeagueForm } from '@/components/leagues/join-league-form';

vi.mock('@/lib/actions/leagues', () => ({ joinLeague: vi.fn() }));

describe('JoinLeagueForm', () => {
	it('renders an accessible code input without errors initially', () => {
		render(<JoinLeagueForm />);

		const input = screen.getByLabelText('Kod ligi');

		expect(input).toBeRequired();
		expect(input).not.toHaveAttribute('aria-invalid', 'true');
		expect(input).not.toHaveAttribute('aria-describedby');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('sends the code and shows errors linked to the input', async () => {
		const user = userEvent.setup();
		vi.mocked(joinLeague).mockResolvedValue({
			success: false,
			errors: ['Nie znaleziono ligi o podanym kodzie'],
			value: 'ZZZ999',
		});

		render(<JoinLeagueForm />);

		await user.type(screen.getByLabelText('Kod ligi'), 'ZZZ999');
		await user.click(screen.getByRole('button', { name: 'Dołącz' }));

		const alert = await screen.findByRole('alert');
		const input = screen.getByLabelText('Kod ligi');

		expect(alert).toHaveTextContent('Nie znaleziono ligi o podanym kodzie');
		expect(input).toHaveAttribute('aria-invalid', 'true');
		expect(input).toHaveAttribute('aria-describedby', alert.id);
		expect(input).toHaveValue('ZZZ999');
		expect(vi.mocked(joinLeague).mock.calls[0][1].get('code')).toBe('ZZZ999');
	});
});
