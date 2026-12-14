import { describe, expect, it } from 'vitest';

import { getInitials } from '@/lib/profile/format';

describe('getInitials', () => {
	it.each([
		['Jan', 'J'],
		['jan kowalski', 'JK'],
		['Jan Maria Kowalski', 'JM'],
		['   Jan    Kowalski  ', 'JK'],
		['łukasz żak', 'ŁŻ'],
		['😀 Fan', '😀F'],
		['', ''],
		['   ', ''],
	])('"%s" → "%s"', (name, initials) => {
		expect(getInitials(name)).toBe(initials);
	});
});
