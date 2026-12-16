import { describe, expect, it, vi } from 'vitest';

import { requireEnvVariable } from '@/lib/utils';

describe('requireEnvVariable', () => {
	it('returns the value of a set variable', () => {
		vi.stubEnv('TEST_VARIABLE', 'value');

		expect(requireEnvVariable('TEST_VARIABLE')).toBe('value');
	});

	it('throws for a missing variable', () => {
		vi.stubEnv('TEST_VARIABLE', undefined);

		expect(() => requireEnvVariable('TEST_VARIABLE')).toThrow(
			'Environment variable TEST_VARIABLE is required',
		);
	});

	it('throws for an empty variable', () => {
		vi.stubEnv('TEST_VARIABLE', '');

		expect(() => requireEnvVariable('TEST_VARIABLE')).toThrow();
	});
});
