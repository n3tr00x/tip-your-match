import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [react()],
	resolve: {
		tsconfigPaths: true,
		alias: {
			// Next.js resolves 'server-only' internally; outside Next it has to be stubbed.
			'server-only': fileURLToPath(new URL('./__tests__/setup/server-only.ts', import.meta.url)),
		},
	},
	test: {
		// Reset vi.fn() state (calls and queued *Once values) and restore vi.spyOn() after each test.
		mockReset: true,
		restoreMocks: true,
		unstubEnvs: true,
		unstubGlobals: true,
		// Coverage is informational (no thresholds). Pages (async Server Components) and
		// queries.ts (need a real DB) are left out on purpose.
		coverage: {
			provider: 'v8',
			include: ['lib/**', 'components/**', 'app/api/**'],
			exclude: ['components/ui/**', 'app/generated/**', '**/types.ts', 'lib/**/queries.ts'],
		},
		projects: [
			{
				extends: true,
				test: {
					name: 'unit',
					environment: 'node',
					include: ['__tests__/{lib,app}/**/*.test.ts'],
				},
			},
			{
				extends: true,
				test: {
					name: 'components',
					environment: 'jsdom',
					include: ['__tests__/components/**/*.test.tsx'],
					setupFiles: ['__tests__/setup/jsdom.ts'],
				},
			},
		],
	},
});
