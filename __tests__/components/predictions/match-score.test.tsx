import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MatchScore } from '@/components/predictions/match-score';

describe('MatchScore', () => {
	it('renders the final score', () => {
		render(<MatchScore fixture={{ homeScore: 2, awayScore: 1 }} />);

		expect(screen.getByText('2:1')).toBeInTheDocument();
	});

	it('renders a goalless score (0 is not treated as missing)', () => {
		render(<MatchScore fixture={{ homeScore: 0, awayScore: 0 }} />);

		expect(screen.getByText('0:0')).toBeInTheDocument();
	});

	it('renders nothing without a score', () => {
		const { container } = render(<MatchScore fixture={{ homeScore: null, awayScore: 1 }} />);

		expect(container).toBeEmptyDOMElement();
	});
});
