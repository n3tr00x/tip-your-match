import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LEAGUE_LIMITS } from '@/lib/leagues/rules';
import type { LeagueMemberEntry } from '@/lib/leagues/types';

import { LeagueMembers } from '@/components/leagues/league-members';

const members: LeagueMemberEntry[] = [
	{ userId: 'admin', name: 'Anna', joinedAt: new Date(), joinedRound: 1, isAdmin: true },
	{ userId: 'me', name: 'Janek', joinedAt: new Date(), joinedRound: 5, isAdmin: false },
];

describe('LeagueMembers', () => {
	it('shows the member count against the limit', () => {
		render(<LeagueMembers members={members} currentUserId="me" />);

		expect(screen.getByRole('heading', { name: /Członkowie/ })).toHaveTextContent(
			`(2/${LEAGUE_LIMITS.MAX_MEMBERS})`,
		);
	});

	it('marks the admin and the current user, with their joined round', () => {
		render(<LeagueMembers members={members} currentUserId="me" />);

		const [admin, me] = screen.getAllByRole('listitem');

		expect(within(admin).getByText('Admin')).toBeInTheDocument();
		expect(within(admin).queryByText('(Ty)')).not.toBeInTheDocument();
		expect(admin).toHaveTextContent('od kolejki 1');

		expect(within(me).getByText('(Ty)')).toBeInTheDocument();
		expect(within(me).queryByText('Admin')).not.toBeInTheDocument();
		expect(me).toHaveTextContent('od kolejki 5');
	});
});
