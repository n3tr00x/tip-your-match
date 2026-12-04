import { describe, expect, it } from 'vitest';

import { generateLeagueCode, normalizeLeagueCode } from '@/lib/leagues/code';
import { CODE_ALPHABET, CODE_LENGTH } from '@/lib/leagues/rules';

describe('normalizeLeagueCode', () => {
	it('uppercases the code', () => {
		expect(normalizeLeagueCode('abc234')).toBe('ABC234');
	});

	it('removes all whitespace, including inside the code', () => {
		expect(normalizeLeagueCode('  ABC 234 ')).toBe('ABC234');
		expect(normalizeLeagueCode('abc\t234\n')).toBe('ABC234');
	});

	it('leaves an already normalized code unchanged', () => {
		expect(normalizeLeagueCode('ABC234')).toBe('ABC234');
	});

	it('is idempotent', () => {
		const once = normalizeLeagueCode(' aB c2 ');

		expect(normalizeLeagueCode(once)).toBe(once);
	});
});

describe('generateLeagueCode', () => {
	const SAMPLES = 1000;
	const codes = Array.from({ length: SAMPLES }, () => generateLeagueCode());

	it(`returns codes of length ${CODE_LENGTH}`, () => {
		for (const code of codes) {
			expect(code).toHaveLength(CODE_LENGTH);
		}
	});

	it('uses only characters from the alphabet', () => {
		const validCode = new RegExp(`^[${CODE_ALPHABET}]+$`);

		for (const code of codes) {
			expect(code).toMatch(validCode);
		}
	});

	it('returns codes that are already normalized', () => {
		for (const code of codes) {
			expect(normalizeLeagueCode(code)).toBe(code);
		}
	});

	it('eventually uses every character of the alphabet', () => {
		const usedCharacters = new Set(codes.join(''));

		expect(usedCharacters.size).toBe(CODE_ALPHABET.length);
	});

	it('returns different codes on each call', () => {
		const sample = codes.slice(0, 100);

		expect(new Set(sample).size).toBe(sample.length);
	});
});
