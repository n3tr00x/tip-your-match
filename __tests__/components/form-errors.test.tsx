import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FormErrors } from '@/components/form-errors';

describe('FormErrors', () => {
	it('renders nothing without errors', () => {
		const { container } = render(<FormErrors id="errors" />);

		expect(container).toBeEmptyDOMElement();
	});

	it('renders nothing for an empty list', () => {
		const { container } = render(<FormErrors id="errors" errors={[]} />);

		expect(container).toBeEmptyDOMElement();
	});

	it('renders every error in an alert list with the given id', () => {
		render(<FormErrors id="errors" errors={['Pierwszy błąd', 'Drugi błąd']} />);

		const alert = screen.getByRole('alert');

		expect(alert).toHaveAttribute('id', 'errors');
		expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
			'Pierwszy błąd',
			'Drugi błąd',
		]);
	});
});
