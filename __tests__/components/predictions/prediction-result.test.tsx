import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { POINTS } from '@/lib/predictions/scoring';

import { getResultVariant, PredictionResult } from '@/components/predictions/prediction-result';

describe('PredictionResult', () => {
	it('shows "Brak typu · 0" when the user did not predict', () => {
		render(<PredictionResult isSaved={false} points={null} />);

		expect(screen.getByText('Brak typu · 0')).toBeInTheDocument();
	});

	it('shows a pending state for a saved but unscored prediction', () => {
		render(<PredictionResult isSaved points={null} />);

		expect(screen.getByText('Oczekuje na rozliczenie')).toBeInTheDocument();
	});

	it.each([
		[POINTS.EXACT, 'Dokładny wynik · +3', 'text-success'],
		[POINTS.OUTCOME, 'Trafiony rezultat · +1', 'text-info'],
		[POINTS.MISS, 'Pudło · 0', 'text-destructive'],
	])('shows the result for %i points', (points, label, className) => {
		render(<PredictionResult isSaved points={points} />);

		const result = screen.getByText(label);

		expect(result).toHaveClass(className);
	});

	it('falls back to the pending state for an unexpected points value', () => {
		render(<PredictionResult isSaved points={7} />);

		expect(screen.getByText('Oczekuje na rozliczenie')).toBeInTheDocument();
	});
});

describe('getResultVariant', () => {
	it('returns no variant for unscored predictions', () => {
		expect(getResultVariant(null)).toBeUndefined();
	});

	it('returns a card style for every points value', () => {
		expect(getResultVariant(POINTS.EXACT)?.cardClassName).toContain('border-success');
		expect(getResultVariant(POINTS.OUTCOME)?.cardClassName).toContain('border-info');
		expect(getResultVariant(POINTS.MISS)?.cardClassName).toContain('border-destructive');
	});
});
