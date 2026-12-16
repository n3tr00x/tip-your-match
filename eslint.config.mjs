import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import simpleImportSort from 'eslint-plugin-simple-import-sort';

const eslintConfig = defineConfig([
	...nextVitals,
	...nextTs,
	{
		plugins: {
			'simple-import-sort': simpleImportSort,
		},
		rules: {
			'simple-import-sort/imports': [
				'error',
				{
					groups: [
						// Side effect imports ('server-only', 'dotenv/config'), except styles
						['^\\u0000(?!.*\\.css$)'],
						['^react$', '^react/', '^next(/|$)'],
						['^@?\\w'],
						['^@/app'],
						['^@/lib'],
						['^@/components(?!/ui)'],
						['^@/components/ui'],
						['^@/'],
						['^\\.'],
						['^\\u0000.*\\.css$'],
					],
				},
			],
			'simple-import-sort/exports': 'error',
		},
	},
	// Override default ignores of eslint-config-next.
	globalIgnores([
		// Default ignores of eslint-config-next:
		'.next/**',
		'out/**',
		'build/**',
		'next-env.d.ts',
		// Vitest coverage report (pnpm test:coverage)
		'coverage/**',
	]),
]);

export default eslintConfig;
