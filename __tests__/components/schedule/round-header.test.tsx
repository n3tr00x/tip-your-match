import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Round } from '@/lib/schedule/rounds';

import { RoundHeader } from '@/components/schedule/round-header';

import { createFixture } from '@/__tests__/helpers/fixtures';

const round: Round = {
	round: 12,
	fixtures: [
		createFixture({ kickoff: new Date('2026-08-14T16:00:00Z'), status: 'FINISHED' }),
		createFixture({ kickoff: new Date('2026-08-15T15:00:00Z'), status: 'FINISHED' }),
		createFixture({ kickoff: new Date('2026-08-16T18:00:00Z') }),
	],
};

describe('RoundHeader', () => {
	it('shows the round number, date range and finished counter', () => {
		render(<RoundHeader round={round} state="upcoming" />);

		expect(screen.getByText('Kolejka 12')).toBeInTheDocument();
		expect(screen.getByText('14.08 – 16.08')).toBeInTheDocument();
		expect(screen.getByText(/2\/3/)).toHaveTextContent('2/3 rozegranych meczów');
	});

	it('marks the current round', () => {
		render(<RoundHeader round={round} state="current" />);

		expect(screen.getByText('Aktualna')).toBeInTheDocument();
		expect(screen.queryByText('Zaległa')).not.toBeInTheDocument();
	});

	it('marks a pending round', () => {
		render(<RoundHeader round={round} state="pending" />);

		expect(screen.getByText('Zaległa')).toBeInTheDocument();
		expect(screen.queryByText('Aktualna')).not.toBeInTheDocument();
	});

	it('shows no badge for finished and upcoming rounds', () => {
		render(<RoundHeader round={round} state="finished" />);

		expect(screen.queryByText('Aktualna')).not.toBeInTheDocument();
		expect(screen.queryByText('Zaległa')).not.toBeInTheDocument();
	});
});
