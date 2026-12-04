import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatDateRange, formatMatchDate, formatMonthYear } from '@/lib/date';

// All inputs use explicit UTC ("Z") so the expected Warsaw values do not depend on
// the time zone of the machine running the tests.

describe('formatMatchDate', () => {
	it('returns an uppercase weekday with the date and the time in Warsaw', () => {
		expect(formatMatchDate('2026-08-15T18:30:00Z')).toEqual({
			date: 'SOB 15.08',
			time: '20:30',
		});
	});

	it('moves a late UTC kickoff to the next day in Warsaw', () => {
		expect(formatMatchDate('2026-01-10T23:30:00Z')).toEqual({
			date: 'NIEDZ 11.01',
			time: '00:30',
		});
	});

	it.each([
		{
			label: 'winter time (UTC+1)',
			input: '2026-01-15T18:00:00Z',
			date: 'CZW 15.01',
			time: '19:00',
		},
		{
			label: 'summer time (UTC+2)',
			input: '2026-07-15T18:00:00Z',
			date: 'ŚR 15.07',
			time: '20:00',
		},
		{
			label: 'just before the DST switch',
			input: '2026-03-29T00:30:00Z',
			date: 'NIEDZ 29.03',
			time: '01:30',
		},
		{
			label: 'just after the DST switch',
			input: '2026-03-29T01:30:00Z',
			date: 'NIEDZ 29.03',
			time: '03:30',
		},
	])('applies the Warsaw offset in $label', ({ input, date, time }) => {
		expect(formatMatchDate(input)).toEqual({ date, time });
	});

	it('accepts a Date, an ISO string and a timestamp', () => {
		const iso = '2026-08-15T18:30:00Z';
		const expected = { date: 'SOB 15.08', time: '20:30' };

		expect(formatMatchDate(new Date(iso))).toEqual(expected);
		expect(formatMatchDate(iso)).toEqual(expected);
		expect(formatMatchDate(Date.parse(iso))).toEqual(expected);
	});
});

describe('formatDateRange', () => {
	it('returns a single date when both ends fall on the same day', () => {
		expect(
			formatDateRange(new Date('2026-08-15T10:00:00Z'), new Date('2026-08-15T20:00:00Z')),
		).toBe('15.08');
	});

	it('returns a range joined with an en dash when the days differ', () => {
		expect(
			formatDateRange(new Date('2026-08-15T10:00:00Z'), new Date('2026-08-17T18:00:00Z')),
		).toBe('15.08 – 17.08');
	});

	it('compares days in Warsaw, not in UTC', () => {
		// Different UTC days (14th and 15th), but both are 15.08 in Warsaw.
		expect(
			formatDateRange(new Date('2026-08-14T22:30:00Z'), new Date('2026-08-15T18:00:00Z')),
		).toBe('15.08');

		// The same UTC day (15th), but 22:30 UTC is already 16.08 in Warsaw.
		expect(
			formatDateRange(new Date('2026-08-15T12:00:00Z'), new Date('2026-08-15T22:30:00Z')),
		).toBe('15.08 – 16.08');
	});
});

describe('formatMonthYear', () => {
	it('returns the Polish month name and the year', () => {
		expect(formatMonthYear('2026-08-15T18:30:00Z')).toBe('sierpień 2026');
	});

	it('uses the Warsaw date at the turn of the year', () => {
		// 31.12 23:30 UTC is already 1 January in Warsaw.
		expect(formatMonthYear('2026-12-31T23:30:00Z')).toBe('styczeń 2027');
	});
});

describe('time zone independence', () => {
	beforeEach(() => {
		// Simulate a server running in another time zone (e.g. Vercel runs in UTC).
		vi.stubEnv('TZ', 'America/Los_Angeles');
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it('formats in Warsaw time regardless of the machine time zone', () => {
		const kickoff = new Date('2026-08-15T18:30:00Z');

		// Sanity check: the stub works, local hours are now Los Angeles hours.
		expect(kickoff.getHours()).toBe(11);
		expect(formatMatchDate(kickoff)).toEqual({ date: 'SOB 15.08', time: '20:30' });
	});
});
