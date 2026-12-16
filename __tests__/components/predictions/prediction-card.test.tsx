import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { savePrediction } from '@/lib/actions/predictions';
import { errorPredictionToast, successPredictionToast } from '@/lib/toasts/predictions';

import { PredictionCard } from '@/components/predictions/prediction-card';

import { createFixture } from '@/__tests__/helpers/fixtures';

vi.mock('@/lib/actions/predictions', () => ({ savePrediction: vi.fn() }));
vi.mock('@/lib/toasts/predictions', () => ({
	successPredictionToast: vi.fn(),
	errorPredictionToast: vi.fn(),
}));

const fixture = createFixture({
	id: 'fixture-1',
	homeTeam: 'Legia Warszawa',
	awayTeam: 'Lech Poznań',
	kickoff: new Date('2026-08-15T15:00:00Z'),
});

const homeInput = () => screen.getByRole('spinbutton', { name: 'Gole: Legia Warszawa' });
const awayInput = () => screen.getByRole('spinbutton', { name: 'Gole: Lech Poznań' });

describe('PredictionCard', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	it('shows the kickoff date, teams and a "Zapisz" button for an open fixture', () => {
		render(<PredictionCard fixture={fixture} isOpen />);

		expect(screen.getByText('SOB 15.08 · 17:00')).toBeInTheDocument();
		expect(homeInput()).toBeEnabled();
		expect(awayInput()).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Zapisz' })).toBeInTheDocument();
		expect(screen.getByText('Brak typu')).toBeInTheDocument();
	});

	it('prefills a saved prediction and offers "Zmień typ"', () => {
		render(
			<PredictionCard
				fixture={fixture}
				isOpen
				prediction={{ homeScore: 2, awayScore: 0, points: null }}
			/>,
		);

		expect(homeInput()).toHaveValue(2);
		expect(awayInput()).toHaveValue(0);
		expect(screen.getByRole('button', { name: 'Zmień typ' })).toBeInTheDocument();
		expect(screen.getByText('Typ zapisany')).toBeInTheDocument();
	});

	it('disables inputs and shows the final score for a finished fixture', () => {
		const finished = { ...fixture, status: 'FINISHED' as const, homeScore: 2, awayScore: 1 };

		render(
			<PredictionCard
				fixture={finished}
				isOpen={false}
				prediction={{ homeScore: 2, awayScore: 1, points: 3 }}
			/>,
		);

		expect(homeInput()).toBeDisabled();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(screen.getByText('2:1')).toBeInTheDocument();
		expect(screen.getByText('Dokładny wynik · +3')).toBeInTheDocument();
	});

	it('shows "Termin do ustalenia" for a postponed fixture', () => {
		render(<PredictionCard fixture={{ ...fixture, status: 'POSTPONED' }} isOpen={false} />);

		expect(screen.getByText('Termin do ustalenia')).toBeInTheDocument();
	});

	it('submits the prediction and shows a success toast', async () => {
		const user = userEvent.setup();
		vi.mocked(savePrediction).mockResolvedValue({
			success: true,
			values: { homeScore: '3', awayScore: '1' },
		});

		render(<PredictionCard fixture={fixture} isOpen />);

		await user.type(homeInput(), '3');
		await user.type(awayInput(), '1');
		await user.click(screen.getByRole('button', { name: 'Zapisz' }));

		await waitFor(() =>
			expect(successPredictionToast).toHaveBeenCalledWith('Legia Warszawa', 'Lech Poznań', {
				homeScore: '3',
				awayScore: '1',
			}),
		);

		const formData = vi.mocked(savePrediction).mock.calls[0][1];
		expect(Object.fromEntries(formData)).toEqual({
			fixtureId: 'fixture-1',
			homeScore: '3',
			awayScore: '1',
		});
		expect(await screen.findByRole('button', { name: 'Zmień typ' })).toBeInTheDocument();
	});

	it('shows an error toast with the action errors', async () => {
		const user = userEvent.setup();
		vi.mocked(savePrediction).mockResolvedValue({
			success: false,
			errors: ['Typowanie na ten mecz jest już zamknięte'],
			values: { homeScore: '1', awayScore: '1' },
		});

		render(<PredictionCard fixture={fixture} isOpen />);

		await user.type(homeInput(), '1');
		await user.type(awayInput(), '1');
		await user.click(screen.getByRole('button', { name: 'Zapisz' }));

		await waitFor(() =>
			expect(errorPredictionToast).toHaveBeenCalledWith([
				'Typowanie na ten mecz jest już zamknięte',
			]),
		);
		expect(successPredictionToast).not.toHaveBeenCalled();
	});

	it('shows a connection error toast when the request itself fails', async () => {
		const user = userEvent.setup();
		vi.mocked(savePrediction).mockRejectedValue(new TypeError('Failed to fetch'));

		render(<PredictionCard fixture={fixture} isOpen />);

		await user.type(homeInput(), '1');
		await user.type(awayInput(), '0');
		await user.click(screen.getByRole('button', { name: 'Zapisz' }));

		await waitFor(() =>
			expect(errorPredictionToast).toHaveBeenCalledWith([
				'Nie udało się połączyć z serwerem. Spróbuj ponownie.',
			]),
		);
	});
});
