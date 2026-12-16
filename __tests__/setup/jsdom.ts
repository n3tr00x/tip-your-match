import '@testing-library/jest-dom/vitest';

import { createElement } from 'react';
import type { ImageProps } from 'next/image';

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
	cleanup();
});

// next/image validates remote hosts against next.config, which is not loaded in tests.
// fill and priority/preload are exposed as data-* attributes so tests can assert on them,
// other Next-only props are dropped (React warns about unknown DOM attributes),
// everything else (sizes, loading, style, ...) is passed through to <img>.
vi.mock('next/image', () => {
	const nextOnlyProps = new Set([
		'quality',
		'placeholder',
		'blurDataURL',
		'loader',
		'unoptimized',
		'overrideSrc',
		'onLoadingComplete',
	]);

	return {
		default: ({ src, fill, priority, preload, ...rest }: ImageProps) =>
			createElement('img', {
				...Object.fromEntries(Object.entries(rest).filter(([key]) => !nextOnlyProps.has(key))),
				src: typeof src === 'string' ? src : 'default' in src ? src.default.src : src.src,
				'data-fill': fill ? '' : undefined,
				'data-priority': priority || preload ? '' : undefined,
			}),
	};
});
