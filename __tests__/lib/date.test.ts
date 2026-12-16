import { describe, expect, it } from 'vitest';

import { formatDateRange, formatMatchDate, formatMonthYear } from '@/lib/date';

describe('formatDateRange', () => {
	it('shows a single date when both dates fall on the same day in Warsaw', () => {
		expect(
			formatDateRange(new Date('2026-08-15T10:00:00Z'), new Date('2026-08-15T19:00:00Z')),
		).toBe('15.08');
	});

	it('shows a range for different days', () => {
		expect(
			formatDateRange(new Date('2026-08-15T15:00:00Z'), new Date('2026-08-17T18:00:00Z')),
		).toBe('15.08 – 17.08');
	});
});

describe('formatMatchDate', () => {
	it('formats an uppercase weekday without a dot, the day and the Warsaw time', () => {
		expect(formatMatchDate(new Date('2026-08-15T15:00:00Z'))).toEqual({
			date: 'SOB 15.08',
			time: '17:00',
		});
	});

	it('uses the Warsaw timezone, so a late UTC kickoff falls on the next day', () => {
		expect(formatMatchDate(new Date('2026-08-15T23:30:00Z'))).toEqual({
			date: 'NIEDZ 16.08',
			time: '01:30',
		});
	});

	it('handles winter time (UTC+1)', () => {
		expect(formatMatchDate('2026-12-13T19:45:00Z').time).toBe('20:45');
	});

	it('accepts strings and timestamps', () => {
		const iso = '2026-08-15T15:00:00Z';

		expect(formatMatchDate(iso)).toEqual(formatMatchDate(new Date(iso).getTime()));
	});
});

describe('formatMonthYear', () => {
	it('formats the Polish month name with the year', () => {
		expect(formatMonthYear('2026-12-13T19:45:00Z')).toBe('grudzień 2026');
	});
});
