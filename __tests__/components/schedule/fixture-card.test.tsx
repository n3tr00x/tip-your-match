import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FixtureCard } from '@/components/schedule/fixture-card';

import { createFixture } from '@/__tests__/helpers/fixtures';

const base = {
	homeTeam: 'Legia Warszawa',
	awayTeam: 'Lech Poznań',
	kickoff: new Date('2026-08-15T15:00:00Z'),
};

describe('FixtureCard', () => {
	it('shows the date, status and placeholders for a scheduled fixture', () => {
		render(<FixtureCard fixture={createFixture(base)} />);

		expect(screen.getByText('SOB 15.08 · 17:00')).toBeInTheDocument();
		expect(screen.getByText('Zaplanowany')).toBeInTheDocument();
		expect(screen.getAllByText('-')).toHaveLength(2);
		expect(screen.getByRole('img', { name: 'Legia Warszawa' })).toBeInTheDocument();
	});

	it('highlights the winner and dims the loser of a finished fixture', () => {
		render(
			<FixtureCard
				fixture={createFixture({ ...base, status: 'FINISHED', homeScore: 0, awayScore: 2 })}
			/>,
		);

		expect(screen.getByText('Zakończony')).toBeInTheDocument();
		expect(screen.getByText('Lech Poznań')).toHaveClass('font-semibold');
		expect(screen.getByText('Legia Warszawa')).toHaveClass('text-muted-foreground');
		expect(screen.getByText('0')).toBeInTheDocument();
		expect(screen.getByText('2')).toBeInTheDocument();
	});

	it('does not highlight anyone after a draw', () => {
		render(
			<FixtureCard
				fixture={createFixture({ ...base, status: 'FINISHED', homeScore: 1, awayScore: 1 })}
			/>,
		);

		for (const team of ['Legia Warszawa', 'Lech Poznań']) {
			expect(screen.getByText(team)).not.toHaveClass('font-semibold');
			expect(screen.getByText(team)).not.toHaveClass('text-muted-foreground');
		}
	});

	it('does not highlight a live leader before the final whistle', () => {
		render(
			<FixtureCard
				fixture={createFixture({ ...base, status: 'LIVE', homeScore: 1, awayScore: 0 })}
			/>,
		);

		expect(screen.getByText('Na żywo')).toBeInTheDocument();
		expect(screen.getByText('Legia Warszawa')).not.toHaveClass('font-semibold');
	});
});
