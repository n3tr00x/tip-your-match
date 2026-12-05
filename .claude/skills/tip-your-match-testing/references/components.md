# Client components (Vitest + React Testing Library, jsdom)

Component tests render a client component in a fake DOM (jsdom) and interact with it the way a user would: find things by role and accessible name, type, click, then check what's on screen. They are the right tool for forms (`useActionState`, pending states, `<FormErrors>`), conditional UI (lock status, saved/unsaved), and the ranking table. They are *not* for async Server Components (`app/**/page.tsx`) — those go to e2e.

## Contents
- Setup guide (for the user to do)
- Querying: how to find elements
- Forms with `useActionState`
- Toasts, navigation, clipboard, timers
- Base UI in jsdom
- Candidates and what to check
- Example: `JoinLeagueForm`

## Setup guide (for the user to do)

This guide was verified on a copy of the repo (Vitest 5.1, React 19.2): the config, the setup file and the example below pass as written.

Check `package.json` / `vitest.config.mts` first; skip whatever already exists. Give the user these steps — don't run them.

1. **Install the libraries**
   ```bash
   pnpm add -D @testing-library/react @testing-library/dom @testing-library/user-event @testing-library/jest-dom jsdom
   ```
   - `@testing-library/react` — `render`, `screen`; `@testing-library/dom` is its peer dependency with the query engine.
   - `@testing-library/user-event` — realistic typing/clicking (focus, keydown, input, change…), better than firing single events.
   - `@testing-library/jest-dom` — DOM matchers like `toBeInTheDocument`, `toBeDisabled`, `toHaveAccessibleDescription`.
   - `jsdom` — the browser-like environment Vitest runs these tests in.
   - `@vitejs/plugin-react` (in the Next docs) is **not needed** here: `tsconfig.json` has `"jsx": "react-jsx"` and Vitest already compiles `.tsx` with it (verified in this repo).

2. **Split Vitest into projects** so lib/action tests stay fast in node and only component tests pay for jsdom. Rule of thumb: `.test.ts` → node, `.test.tsx` → jsdom.
   ```ts
   // vitest.config.mts
   import { defineConfig } from 'vitest/config';

   export default defineConfig({
   	resolve: {
   		tsconfigPaths: true,
   	},
   	test: {
   		projects: [
   			{
   				extends: true,
   				test: {
   					name: 'unit',
   					environment: 'node',
   					include: ['__tests__/**/*.test.ts'],
   				},
   			},
   			{
   				extends: true,
   				test: {
   					name: 'components',
   					environment: 'jsdom',
   					include: ['__tests__/**/*.test.tsx'],
   					setupFiles: ['__tests__/setup/components.ts'],
   				},
   			},
   		],
   	},
   });
   ```
   `extends: true` makes each project inherit the root options (the `@/` alias). Run one project with `pnpm test:run --project components`.

3. **Setup file** `__tests__/setup/components.ts`:
   ```ts
   import '@testing-library/jest-dom/vitest';

   import { cleanup } from '@testing-library/react';
   import { afterEach } from 'vitest';

   afterEach(() => {
   	cleanup();
   });
   ```
   - The jest-dom import registers the matchers *and* their TypeScript types for Vitest.
   - `cleanup` unmounts rendered components after each test. RTL only does it automatically when Vitest `globals: true`, which this repo doesn't use.

4. Run `pnpm test:run` — existing lib tests should still pass under the `unit` project.

## Querying: how to find elements

Query like a user (and a screen reader) would. Priority:
1. `getByRole('button', { name: 'Dołącz' })`, `getByRole('textbox', { name: 'Kod ligi' })`, `getByRole('spinbutton', { name: 'Gole: Legia Warszawa' })` (number inputs are `spinbutton`), `getByRole('alert')` for `<FormErrors>`, `getByRole('columnheader', { name: … })`, `getByRole('row')`.
2. `getByLabelText('Kod ligi')` — the label is linked via `useId()`/`htmlFor`.
3. `getByText(...)` for non-interactive text (status labels like `'Zamknięte'`).
4. `getByTestId` only as a last resort — this repo doesn't use test ids, don't add them just for tests.

`getBy*` throws if missing, `queryBy*` returns `null` (use it to assert absence: `expect(screen.queryByRole('alert')).not.toBeInTheDocument()`), `findBy*` waits (use after async actions).

If a role query fails, that's often a real accessibility gap — mention it to the user rather than switching to `getByTestId`.

Accessibility checks that are cheap and match the project rules (`useId()` + `aria-describedby`):
```ts
expect(input).toHaveAttribute('aria-invalid', 'true');
expect(input).toHaveAccessibleDescription('Nie znaleziono ligi o podanym kodzie');
```

## Forms with `useActionState`

The form imports a server action (`joinLeague`, `createLeague`, `savePrediction`, `updateProfile`). Mock the action module — the action itself is tested separately in node (see `server-actions.md`). Here we test how the form reacts to the states the action returns.

```ts
import { joinLeague } from '@/lib/actions/leagues';

vi.mock('@/lib/actions/leagues', () => ({ joinLeague: vi.fn() }));

vi.mocked(joinLeague).mockResolvedValue({
	success: false,
	errors: ['Nie znaleziono ligi o podanym kodzie'],
	value: 'ABC234',
});
```

What to check:
- the action receives the form data (`vi.mocked(joinLeague).mock.calls[0][1].get('code')`),
- errors render inside `role="alert"` and the input is linked to them (`aria-invalid`, accessible description),
- the input keeps the submitted value (`defaultValue={state.value}`) after an error,
- pending UI: button text changes ("Dołączanie…", "Zapisywanie…") and it's disabled while the action is running.

To observe the pending state, return a promise you resolve manually:
```ts
let resolveAction!: (state: LeagueFormState) => void;
vi.mocked(joinLeague).mockReturnValue(new Promise((resolve) => (resolveAction = resolve)));

await user.click(screen.getByRole('button', { name: 'Dołącz' }));
expect(screen.getByRole('button', { name: 'Dołączanie…' })).toBeDisabled();

resolveAction({ success: false, errors: ['…'] });
expect(await screen.findByRole('alert')).toHaveTextContent('…');
```

Inputs with `required` that are empty block the submit in jsdom too (verified: the action isn't called). Type a value in tests that need the action to run; server-side validation messages come from the mocked state anyway. "Empty field doesn't submit" is a valid, cheap test.

`PredictionCard` wraps the action in its own callback and calls toasts — mock `@/lib/actions/predictions` **and** `@/lib/toasts/predictions`, then check `successPredictionToast` / `errorPredictionToast` calls, and that a thrown action (network failure) produces the `'Nie udało się połączyć z serwerem. Spróbuj ponownie.'` error instead of crashing.

## Toasts, navigation, clipboard, timers

- **Toasts**: components call helpers from `lib/toasts/*` → mock the helper module and assert calls. Rendering real toasts requires `<Toaster>` and portals; only do it when the toast content itself is under test.
- **`next/navigation`**: `vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/leagues/abc'), useRouter: vi.fn(() => ({ push: vi.fn(), refresh: vi.fn() })) }))`.
- **`next/link`** and **`next/image`** render fine in jsdom without mocks (verified with `NavLinks` and `PredictionCard`/`TeamInfo`).
- **Clipboard**: `userEvent.setup()` installs its own clipboard stub on `navigator.clipboard`. Create the user first, then spy: `const writeText = vi.spyOn(navigator.clipboard, 'writeText')`. For the "no clipboard API" branch: `Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })`.
- **Timers** (`CopyCodeButton` resets after `COPIED_RESET_MS`): `vi.useFakeTimers({ shouldAdvanceTime: true })` and `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, then `act(() => vi.advanceTimersByTime(2000))`. Restore with `vi.useRealTimers()`.
- **Dates on screen** come from `formatMatchDate` (Warsaw time) — build fixtures with UTC `Z` kickoffs and assert the Warsaw text.

## Base UI in jsdom

The UI kit is Base UI (not Radix). Verified without any polyfills: `JoinLeagueForm`, `PredictionCard`, `CopyCodeButton`, `NavLinks`, `RankingTable`. Interactive primitives (`AlertDialog` in `leave-league-dialog`, `Accordion` in schedule, `Toast`) may touch APIs jsdom lacks. Add polyfills to the setup file **only when an error names them**:
```ts
// __tests__/setup/components.ts — only if needed
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= (query) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false });
```
`matchMedia` matters for anything under `next-themes` (`ThemeToggle`). For dialogs, query the portal content with `screen` (it searches the whole document) and wait with `findByRole('alertdialog')`. Check `.agents/skills/shadcn/rules/base-vs-radix.md` when a Radix-style API doesn't exist.

## Candidates and what to check

| Component | Worth checking |
| --- | --- |
| `form-errors.tsx` | nothing rendered for `undefined`/`[]`; one `li` per error inside `role="alert"` with the given `id` |
| `predictions/score-input.tsx` | accessible name `Gole: <team>`, `min 0`/`max 20`, `required`, `defaultValue` |
| `predictions/lock-status.tsx` | open → "Do HH:MM" = deadline in Warsaw; closed & `SCHEDULED` → "Zamknięte"; other statuses → `STATUS_LABELS` |
| `predictions/prediction-card.tsx` | open vs closed (fieldset disabled, button vs score), button label Zapisz / Zmień typ / Zapisywanie…, `POSTPONED` → "Termin do ustalenia", toasts on success/error, network failure handled |
| `leagues/join-league-form.tsx`, `create-league-form.tsx` | submit sends the value, pending state, errors + aria wiring, value kept |
| `leagues/copy-code-button.tsx` | copies the code, success toast, icon swap and reset after 2 s, error toast without clipboard / on rejection |
| `ranking/ranking-table.tsx` | rows rendered, sorting toggles `aria-sort`, current user row highlighted, pagination at `PAGE_SIZE` (20) rows, search filter if present |
| `nav-links.tsx` | `aria-current="page"` on the active link, nested paths, not on prefix look-alikes |
| `profile/profile-form.tsx` | limits from `PROFILE_LIMITS`, errors, success feedback |

## Example: `JoinLeagueForm`

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { joinLeague } from '@/lib/actions/leagues';

import { JoinLeagueForm } from '@/components/leagues/join-league-form';

vi.mock('@/lib/actions/leagues', () => ({ joinLeague: vi.fn() }));

describe('JoinLeagueForm', () => {
	afterEach(() => {
		vi.clearAllMocks();
	});

	it('sends the typed code to the action', async () => {
		const user = userEvent.setup();
		vi.mocked(joinLeague).mockResolvedValue({ success: false });
		render(<JoinLeagueForm />);

		await user.type(screen.getByRole('textbox', { name: 'Kod ligi' }), 'abc234');
		await user.click(screen.getByRole('button', { name: 'Dołącz' }));

		const formData = vi.mocked(joinLeague).mock.calls[0][1];
		expect(formData.get('code')).toBe('abc234');
	});

	it('shows the error linked to the input and keeps the value', async () => {
		const user = userEvent.setup();
		vi.mocked(joinLeague).mockResolvedValue({
			success: false,
			errors: ['Nie znaleziono ligi o podanym kodzie'],
			value: 'ABC234',
		});
		render(<JoinLeagueForm />);

		await user.type(screen.getByRole('textbox', { name: 'Kod ligi' }), 'ABC234');
		await user.click(screen.getByRole('button', { name: 'Dołącz' }));

		const input = screen.getByRole('textbox', { name: 'Kod ligi' });
		expect(await screen.findByRole('alert')).toHaveTextContent('Nie znaleziono ligi o podanym kodzie');
		expect(input).toHaveAttribute('aria-invalid', 'true');
		expect(input).toHaveAccessibleDescription('Nie znaleziono ligi o podanym kodzie');
		expect(input).toHaveValue('ABC234');
	});
});
```
