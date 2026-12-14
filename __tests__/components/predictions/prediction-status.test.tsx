import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PredictionStatus } from '@/components/predictions/prediction-status';

describe('PredictionStatus', () => {
	it('shows the scored result for a finished fixture', () => {
		render(<PredictionStatus status="FINISHED" isSaved points={3} />);

		expect(screen.getByText('Dokładny wynik · +3')).toBeInTheDocument();
	});

	it('shows "Brak typu · 0" for a finished fixture without a prediction', () => {
		render(<PredictionStatus status="FINISHED" isSaved={false} points={null} />);

		expect(screen.getByText('Brak typu · 0')).toBeInTheDocument();
	});

	it('shows "Brak typu" before the match without a prediction', () => {
		render(<PredictionStatus status="SCHEDULED" isSaved={false} points={null} />);

		expect(screen.getByText('Brak typu')).toBeInTheDocument();
	});

	it.each(['SCHEDULED', 'LIVE'] as const)(
		'shows "Typ zapisany" for a saved prediction (%s)',
		(status) => {
			render(<PredictionStatus status={status} isSaved points={null} />);

			expect(screen.getByText('Typ zapisany')).toBeInTheDocument();
		},
	);
});
