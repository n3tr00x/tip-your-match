import { describe, expect, it } from 'vitest';

import { getInitials } from '@/lib/profile/format';

describe('getInitials', () => {
	it('returns the first letters of the first and last name', () => {
		expect(getInitials('Jan Kowalski')).toBe('JK');
	});

	it('uppercases the initials', () => {
		expect(getInitials('jan kowalski')).toBe('JK');
	});

	it('returns a single letter for a single-word name', () => {
		expect(getInitials('Hubert')).toBe('H');
	});

	it('uses only the first two words', () => {
		expect(getInitials('Jan Maria Kowalski')).toBe('JM');
	});

	it('ignores leading, trailing and repeated whitespace', () => {
		expect(getInitials('  Jan   Kowalski  ')).toBe('JK');
		expect(getInitials('Jan\tKowalski\n')).toBe('JK');
	});

	it('handles Polish diacritics', () => {
		expect(getInitials('łukasz żółw')).toBe('ŁŻ');
	});

	it('keeps characters outside the BMP (e.g. emoji) intact', () => {
		expect(getInitials('😀 Fan')).toBe('😀F');
	});

	it('returns an empty string for empty or blank input', () => {
		expect(getInitials('')).toBe('');
		expect(getInitials('   ')).toBe('');
	});
});
