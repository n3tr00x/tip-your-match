import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LockStatus } from '@/components/predictions/lock-status';

// 17:00 in Warsaw (summer time, UTC+2)
const KICKOFF = new Date('2026-08-15T15:00:00Z');

describe('LockStatus', () => {
	it('shows the Warsaw deadline (5 min before kickoff) while open', () => {
		render(<LockStatus fixture={{ kickoff: KICKOFF, status: 'SCHEDULED' }} isOpen />);

		expect(screen.getByText('Do 16:55')).toBeInTheDocument();
	});

	it('shows "Zamknięte" for a scheduled fixture after the deadline', () => {
		render(<LockStatus fixture={{ kickoff: KICKOFF, status: 'SCHEDULED' }} isOpen={false} />);

		expect(screen.getByText('Zamknięte')).toBeInTheDocument();
	});

	it.each([
		['LIVE', 'Na żywo'],
		['FINISHED', 'Zakończony'],
		['POSTPONED', 'Przełożony'],
		['CANCELLED', 'Odwołany'],
	] as const)('shows the status label for a %s fixture', (status, label) => {
		render(<LockStatus fixture={{ kickoff: KICKOFF, status }} isOpen={false} />);

		expect(screen.getByText(label)).toBeInTheDocument();
	});
});
