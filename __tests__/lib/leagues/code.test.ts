import { describe, expect, it } from 'vitest';

import { generateLeagueCode, normalizeLeagueCode } from '@/lib/leagues/code';
import { CODE_ALPHABET, CODE_LENGTH } from '@/lib/leagues/rules';

describe('generateLeagueCode', () => {
	it('generates codes of the configured length using only the allowed alphabet', () => {
		for (let i = 0; i < 100; i++) {
			const code = generateLeagueCode();

			expect(code).toHaveLength(CODE_LENGTH);
			expect([...code].every((char) => CODE_ALPHABET.includes(char))).toBe(true);
		}
	});

	it('never uses the digits 0 and 1 (easy to confuse with O and I)', () => {
		expect(CODE_ALPHABET).not.toMatch(/[01]/);
	});

	it('generates different codes', () => {
		const codes = new Set(Array.from({ length: 50 }, generateLeagueCode));

		expect(codes.size).toBeGreaterThan(1);
	});
});

describe('normalizeLeagueCode', () => {
	it('removes all whitespace and uppercases the code', () => {
		expect(normalizeLeagueCode('  ab cd\t23 \n')).toBe('ABCD23');
	});

	it('leaves an already normalized code unchanged', () => {
		expect(normalizeLeagueCode('ABCD23')).toBe('ABCD23');
	});
});
