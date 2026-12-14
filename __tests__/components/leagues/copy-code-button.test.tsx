import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorCopyCodeToast, successCopyCodeToast } from '@/lib/toasts/leagues';

import { CopyCodeButton } from '@/components/leagues/copy-code-button';

vi.mock('@/lib/toasts/leagues', () => ({
	successCopyCodeToast: vi.fn(),
	errorCopyCodeToast: vi.fn(),
}));

const button = () => screen.getByRole('button', { name: 'Kopiuj kod ligi' });
const icon = () => button().querySelector('svg');

function setClipboard(clipboard: Pick<Clipboard, 'writeText'> | undefined) {
	// jsdom has no Clipboard API, so it is defined per test.
	Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
}

// act() waits for the async click handler (await clipboard.writeText) and the state update.
async function click() {
	await act(async () => {
		fireEvent.click(button());
	});
}

describe('CopyCodeButton', () => {
	const writeText = vi.fn<Clipboard['writeText']>();

	beforeEach(() => {
		// Fake only timeouts: React schedules effects with other primitives that must keep running.
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		writeText.mockResolvedValue(undefined);
		setClipboard({ writeText });
	});

	afterEach(() => {
		vi.useRealTimers();
		setClipboard(undefined);
	});

	it('copies the code, shows a toast and a check icon that resets after 2 s', async () => {
		render(<CopyCodeButton code="ABC234" />);

		expect(icon()).toHaveClass('lucide-copy');

		await click();

		expect(writeText).toHaveBeenCalledWith('ABC234');
		expect(successCopyCodeToast).toHaveBeenCalledWith('ABC234');
		expect(icon()).toHaveClass('lucide-check');

		act(() => {
			vi.advanceTimersByTime(1999);
		});
		expect(icon()).toHaveClass('lucide-check');

		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(icon()).toHaveClass('lucide-copy');
	});

	it('shows an error toast when writing to the clipboard fails', async () => {
		writeText.mockRejectedValue(new Error('denied'));
		render(<CopyCodeButton code="ABC234" />);

		await click();

		expect(errorCopyCodeToast).toHaveBeenCalled();
		expect(successCopyCodeToast).not.toHaveBeenCalled();
		expect(icon()).toHaveClass('lucide-copy');
	});

	it('shows an error toast when the Clipboard API is unavailable (e.g. HTTP)', async () => {
		setClipboard(undefined);
		render(<CopyCodeButton code="ABC234" />);

		await click();

		expect(errorCopyCodeToast).toHaveBeenCalled();
		expect(writeText).not.toHaveBeenCalled();
	});
});
