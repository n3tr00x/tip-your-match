import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RankingPagination } from '@/components/ranking/ranking-pagination';

function renderPagination(props: Partial<Parameters<typeof RankingPagination>[0]> = {}) {
	const handlers = { onPreviousPage: vi.fn(), onNextPage: vi.fn() };

	render(
		<RankingPagination
			pageIndex={1}
			pageCount={5}
			canPreviousPage
			canNextPage
			{...handlers}
			{...props}
		/>,
	);

	return handlers;
}

describe('RankingPagination', () => {
	it('renders nothing for a single page', () => {
		renderPagination({ pageIndex: 0, pageCount: 1 });

		expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
	});

	it('shows the 1-based page number', () => {
		renderPagination();

		expect(screen.getByRole('navigation', { name: 'Strony rankingu' })).toHaveTextContent(
			'Strona 2 z 5',
		);
	});

	it('calls the handlers when the buttons are clicked', async () => {
		const user = userEvent.setup();
		const { onPreviousPage, onNextPage } = renderPagination();

		await user.click(screen.getByRole('button', { name: 'Poprzednia strona' }));
		await user.click(screen.getByRole('button', { name: 'Następna strona' }));

		expect(onPreviousPage).toHaveBeenCalledOnce();
		expect(onNextPage).toHaveBeenCalledOnce();
	});

	it('disables buttons that cannot be used', () => {
		renderPagination({ pageIndex: 0, canPreviousPage: false, canNextPage: true });

		expect(screen.getByRole('button', { name: 'Poprzednia strona' })).toBeDisabled();
		expect(screen.getByRole('button', { name: 'Następna strona' })).toBeEnabled();
	});
});
