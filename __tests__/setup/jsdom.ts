import '@testing-library/jest-dom/vitest';

import { createElement, type ImgHTMLAttributes } from 'react';

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
	cleanup();
});

// next/image validates remote hosts against next.config, which is not loaded in tests.
vi.mock('next/image', () => ({
	default: ({
		src,
		alt,
		width,
		height,
		className,
	}: ImgHTMLAttributes<HTMLImageElement> & { src: string }) =>
		createElement('img', { src, alt, width, height, className }),
}));
