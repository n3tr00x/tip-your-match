import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StandingStats } from '@/components/ranking/standing-stats';

describe('StandingStats', () => {
	it('invites the user to predict when they have no scored predictions', () => {
		render(<StandingStats standing={null} />);

		expect(screen.getByText(/Nie masz jeszcze rozliczonych typów/)).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Typuj mecze' })).toHaveAttribute(
			'href',
			'/predictions',
		);
	});

	it('shows the position, number of players and points', () => {
		render(<StandingStats standing={{ position: 4, totalPlayers: 27, points: 42 }} />);

		expect(screen.getByText('Miejsce w rankingu').nextElementSibling).toHaveTextContent('4 / 27');
		expect(screen.getByText('Punkty').nextElementSibling).toHaveTextContent('42');
		expect(screen.getByRole('link', { name: 'Zobacz pełny ranking' })).toHaveAttribute(
			'href',
			'/ranking',
		);
	});
});
