# E2E tests with Playwright — a beginner's guide for this project

The user is new to e2e. When this reference is used, **explain as you go**: say what each piece is for before showing it, introduce one concept at a time, and prefer a small working first test over a complete setup. In writer mode, write the spec files; the setup (installing, config, scripts) stays the user's job — give it as steps.

## Contents
- What e2e is, and what it's for here
- Vocabulary
- Setup guide (for the user to do)
- Logging in once: the setup project
- Data: what the app needs in the database
- First three flows, with code
- Running and debugging
- Habits that keep e2e tests reliable
- Later: CI

## What e2e is, and what it's for here

An end-to-end test starts the real app (`next dev` or `next start`), opens a real browser, and clicks through it like a user — real proxy, real server actions, real better-auth cookies, real database. Nothing is mocked.

That makes e2e tests the only tests that catch "all pieces work, but not together" bugs: `proxy.ts` redirecting wrongly, a server action that works in a unit test but the form never sends the field, the session cookie not being set. It also makes them **slow** (seconds per test) and **more fragile** (they depend on data, timing, the network). So:

```
          /\        e2e (Playwright)  — a handful of critical user flows
         /  \
        /----\      components (RTL)  — forms and UI states
       /      \
      /--------\    unit (Vitest)     — scoring, lock, rounds, actions: most tests live here
```

In tip-your-match, e2e is worth it for: login/registration and route protection, saving a prediction end to end, creating and joining a league, and pages that are async Server Components (which Vitest can't render). Edge cases (21 goals, 1 ms before the deadline) stay in unit tests.

## Vocabulary

- **Browser / context / page** — Playwright starts a browser; each test gets a fresh **context** (like a new incognito window: no cookies) and a **page** (a tab) inside it. Tests don't share state unless you make them.
- **Locator** — a description of how to find an element, e.g. `page.getByRole('button', { name: 'Zapisz' })`. Same philosophy as React Testing Library: role and accessible name first.
- **Auto-waiting** — actions (`click`, `fill`) and web-first assertions (`await expect(locator).toBeVisible()`) retry until the element is ready or a timeout hits. That's why you never need `waitForTimeout`.
- **`baseURL`** — lets tests call `page.goto('/leagues')` instead of full URLs.
- **`webServer`** — Playwright starts the app before the tests and stops it after.
- **`storageState`** — a saved file with cookies/localStorage. Log in once, save it, reuse it in every test → tests start already logged in.
- **Trace** — a recording of a failed test (DOM snapshots, network, console) you can replay in the trace viewer.

## Setup guide (for the user to do)

1. **Install Playwright and a browser**
   ```bash
   pnpm add -D @playwright/test
   pnpm exec playwright install chromium
   ```
   (`pnpm create playwright` does the same interactively and also generates example files; the manual way keeps the repo cleaner.) One browser is enough to start; Firefox/WebKit can come later.

2. **`playwright.config.ts`** in the repo root:
   ```ts
   import { defineConfig, devices } from '@playwright/test';

   export default defineConfig({
   	testDir: './e2e',
   	fullyParallel: false,
   	retries: process.env.CI ? 2 : 0,
   	reporter: 'html',
   	use: {
   		baseURL: 'http://localhost:3000',
   		trace: 'on-first-retry',
   		locale: 'pl-PL',
   		timezoneId: 'Europe/Warsaw',
   	},
   	projects: [
   		{ name: 'setup', testMatch: /.*\.setup\.ts/ },
   		{
   			name: 'chromium',
   			use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
   			dependencies: ['setup'],
   		},
   	],
   	webServer: {
   		command: 'pnpm dev',
   		url: 'http://localhost:3000',
   		reuseExistingServer: !process.env.CI,
   	},
   });
   ```
   - `testDir: './e2e'` keeps specs away from Vitest (`__tests__/**/*.test.*`); e2e files end in `.spec.ts`, so the two runners never pick up each other's files.
   - `locale`/`timezoneId` make dates on screen match what a Polish user sees.
   - `fullyParallel: false` to start — tests share one database; parallelism can come later once tests don't step on each other.
   - `reuseExistingServer` — if `pnpm dev` is already running locally, Playwright uses it.

3. **Ignore generated files** in `.gitignore`: `/e2e/.auth/`, `/test-results/`, `/playwright-report/`, `/blob-report/`, `/playwright/.cache/`.

4. **Script**: `"test:e2e": "playwright test"` in `package.json`.

5. **Before running**: `pnpm prisma:dev` must be running, and the dev DB needs fixtures (`pnpm sync:fixtures`) — see "Data" below.

## Logging in once: the setup project

Better-auth email/password is the simplest path (OAuth with Discord/Google is not tested in e2e — it would need real third-party accounts). Registration in this app redirects to `/login` without signing in, so the setup registers a fresh user, logs in, and saves the cookies:

```ts
// e2e/auth.setup.ts
import { expect, test as setup } from '@playwright/test';

const authFile = 'e2e/.auth/user.json';

setup('register and log in', async ({ page }) => {
	const email = `e2e-${Date.now()}@test.local`;
	const password = 'haslo-e2e-123';

	await page.goto('/register');
	await page.getByLabel('Adres e-mail').fill(email);
	await page.getByLabel('Hasło', { exact: true }).fill(password);
	await page.getByLabel('Powtórz hasło').fill(password);
	await page.getByRole('button', { name: 'Zarejestruj się' }).click();
	await expect(page).toHaveURL('/login');

	await page.getByLabel('Adres e-mail').fill(email);
	await page.getByLabel('Hasło', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Zaloguj się' }).click();
	await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible();

	await page.context().storageState({ path: authFile });
});
```

Why `{ exact: true }` on "Hasło": label matching is substring + case-insensitive by default, so on the register page "Hasło" also matches "Powtórz hasło" and Playwright refuses to guess (strict mode error). Good lesson: when a locator matches two elements, make it more specific; don't use `.first()` to silence it.

A unique email per run (`Date.now()`) avoids "user already exists" on the second run.

## Data: what the app needs in the database

E2E uses the same database as `pnpm dev` (`DATABASE_URL` from `.env`), so:
- **Only ever local.** Never point `.env` at Neon while running e2e — tests create users and leagues.
- **Leagues and predictions need a current season** (`getCurrentSeasonRound`), i.e. fixtures synced with `pnpm sync:fixtures`.
- **Predicting needs an open fixture** (`SCHEDULED`, kickoff more than 5 minutes away). Real fixtures depend on the calendar (breaks between rounds, end of season), so a prediction test using real data will be flaky. Once you get there, seed a dedicated fixture with a kickoff relative to now (e.g. `Date.now() + 2 days`) in a small script or in a Playwright `globalSetup` that uses `prisma`, and remove it afterwards. Start with flows that don't need this.
- Test users accumulate. Use a recognisable email pattern (`e2e-…@test.local`) so they can be cleaned up later with a script, just like `seed:ranking --clean` does for fake players.

## First three flows, with code

Suggested order — each adds one new idea.

### 1. Route protection (no login needed)
New idea: overriding `storageState` to be logged out.

```ts
// e2e/auth.spec.ts
import { expect, test } from '@playwright/test';

test.describe('when logged out', () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test('redirects protected pages to /login', async ({ page }) => {
		await page.goto('/ranking');

		await expect(page).toHaveURL('/login');
	});
});

test('logged-in user is sent from /login to the dashboard', async ({ page }) => {
	await page.goto('/login');

	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible();
});
```

### 2. Create a league and see its code
New idea: a flow across pages ending in a redirect from a server action.

```ts
// e2e/leagues.spec.ts
import { expect, test } from '@playwright/test';

test('creates a league and shows its invite code', async ({ page }) => {
	const name = `Liga E2E ${Date.now()}`;

	await page.goto('/leagues');
	await page.getByLabel('Nazwa Ligi').fill(name);
	await page.getByRole('button', { name: 'Utwórz Ligę' }).click();

	await expect(page).toHaveURL(/\/leagues\/.+/);
	await expect(page.getByRole('heading', { name })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Kopiuj kod ligi' })).toBeVisible();
});
```
Note: each user can create `LEAGUE_LIMITS.MAX_CREATED` leagues per season. The setup creates a new user per run, so this is fine; if you reuse a user, you'll hit the limit.

### 3. A second user joins with the code
New idea: two browser contexts in one test (two different users).

Register the second user inside the test (or a second setup file saving `e2e/.auth/user2.json`), create a context with `browser.newContext({ storageState: 'e2e/.auth/user2.json' })`, read the code from the first user's page (`page.locator('code').textContent()` is acceptable here — it's the only `<code>` on the page — or better, give it an accessible name), fill "Kod ligi", click "Dołącz", and assert both members are listed.

Later: saving a prediction (needs a seeded open fixture), the ranking page after `sync:fixtures` scores a finished match.

## Running and debugging

- `pnpm test:e2e` — headless run, HTML report on failure.
- `pnpm exec playwright test --ui` — **best for learning**: watch each step, time-travel through snapshots, pick locators.
- `pnpm exec playwright test --headed --project chromium e2e/leagues.spec.ts` — see the browser for one file.
- `pnpm exec playwright codegen http://localhost:3000` — click around and Playwright writes the code; good for discovering locators, but clean the result up (it over-records).
- `pnpm exec playwright show-report` — open the last report; failed tests with traces can be replayed.

## Habits that keep e2e tests reliable

- Locators by role/label/text — not CSS classes (Tailwind classes change all the time).
- Web-first assertions (`await expect(locator)…`) instead of `waitForTimeout` or checking `isVisible()` once.
- Each test sets up what it needs; never rely on another test having run first.
- Unique data per run (timestamps in names/emails).
- Assert what the user sees (heading, toast text, URL), not implementation details.
- Keep the suite small. If a case can be checked in a unit test, check it there.

## Later: CI

Once the suite is stable locally, a GitHub Actions job can run it: a Postgres service container, `prisma migrate deploy`, a seed step for a season and fixtures (CI can't rely on the football-data API), `pnpm build`, then `playwright test` with `webServer.command: 'pnpm start'`. Treat that as a separate task.
