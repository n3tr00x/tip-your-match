import { describe, expect, it } from 'vitest';

import { PROFILE_LIMITS } from '@/lib/profile/rules';
import { profileSchema } from '@/lib/profile/schema';

function errorsFor(input: unknown) {
	const result = profileSchema.safeParse(input);

	return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('profileSchema', () => {
	it('trims the name and bio', () => {
		expect(profileSchema.parse({ name: '  Janek  ', bio: '  Kibic  ' })).toEqual({
			name: 'Janek',
			bio: 'Kibic',
		});
	});

	it('turns an empty or whitespace-only bio into null', () => {
		expect(profileSchema.parse({ name: 'Janek', bio: '' }).bio).toBeNull();
		expect(profileSchema.parse({ name: 'Janek', bio: '   ' }).bio).toBeNull();
	});

	it('accepts a null bio', () => {
		expect(profileSchema.parse({ name: 'Janek', bio: null }).bio).toBeNull();
	});

	it('rejects a name that is too short after trimming', () => {
		expect(errorsFor({ name: ' J ', bio: null })).toEqual([
			`Nazwa musi mieć co najmniej ${PROFILE_LIMITS.NAME_MIN} znaki`,
		]);
	});

	it('accepts names at the length limits', () => {
		expect(errorsFor({ name: 'x'.repeat(PROFILE_LIMITS.NAME_MIN), bio: null })).toEqual([]);
		expect(errorsFor({ name: 'x'.repeat(PROFILE_LIMITS.NAME_MAX), bio: null })).toEqual([]);
	});

	it('rejects a name that is too long', () => {
		expect(errorsFor({ name: 'x'.repeat(PROFILE_LIMITS.NAME_MAX + 1), bio: null })).toEqual([
			`Nazwa może mieć maksymalnie ${PROFILE_LIMITS.NAME_MAX} znaków`,
		]);
	});

	it('rejects a missing name (FormData.get returns null)', () => {
		expect(errorsFor({ name: null, bio: null })).toEqual(['Podaj nazwę']);
	});

	it('rejects a bio that is too long', () => {
		expect(errorsFor({ name: 'Janek', bio: 'x'.repeat(PROFILE_LIMITS.BIO_MAX + 1) })).toEqual([
			`Opis może mieć maksymalnie ${PROFILE_LIMITS.BIO_MAX} znaków`,
		]);
	});
});
