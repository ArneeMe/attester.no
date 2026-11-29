import { expect, test, type Page } from '@playwright/test';

async function signInAsOwner(page: Page) {
    const exp = Math.floor(Date.now() / 1000) + 900;
    await page.addInitScript(([key, session]) => window.localStorage.setItem(key as string, JSON.stringify(session)), ['nhostSession', {
        accessToken: 'e2e-access-token', accessTokenExpiresIn: 900,
        refreshTokenId: '2c35b6f3-c4b9-48e3-978a-d4d0f1d42e24', refreshToken: '2c35b6f3-c4b9-48e3-978a-d4d0f1d42e24',
        user: { id: '00000000-0000-0000-0000-000000000001', email: 'eier@example.com', displayName: 'Eier', roles: ['user'] },
        decodedToken: { exp, sub: '00000000-0000-0000-0000-000000000001' },
    }] as const);
    await page.route('**/*.nhost.run/**', (route) => route.abort());
    await page.route('**/api/v1/admin/errors', (route) => route.fulfill({ json: { errors: [] } }));
    await page.route('**/api/v1/admin/metrics', (route) => route.fulfill({ json: {
        totals: { organizations: 3, members: 7, templates: 5, certificates: 41, pending: 2 },
        weeks: [{ week: '2026-11-16', certificates: 4 }, { week: '2026-11-23', certificates: 9 }],
        organizations: [{ slug: 'echo', name: 'echo', certificates: 13, pending: 2, lastIssued: '2026-11-27T10:00:00Z' }],
        users: { total: 12, active7: 4, active30: 9, sessions: 5 },
    } }));
    await page.route('**/api/v1/admin/ops', (route) => route.fulfill({ json: {
        queues: { notices: 0, deliveries: { queued: 1 } },
        process: { startedAt: '2026-11-28T08:00:00Z', memoryMb: 180 },
        traffic: [{ route: '/org/:slug/submissions', requests: 120, clientErrors: 3, serverErrors: 0, avgMs: 45 }],
    } }));
}

test('the owner sees how the platform is used on the numbers page', async ({ page }) => {
    await signInAsOwner(page);
    await page.goto('/admin/status');
    await expect(page).toHaveURL(/\/admin\/tall$/);
    await expect(page.getByText('Attester utstedt')).toBeVisible({ timeout: 60000 });
    await expect(page.getByText('41', { exact: true })).toBeVisible();
    await expect(page.getByText('Logget inn siste 7 dager')).toBeVisible();
    await expect(page.getByRole('cell', { name: /echo/ })).toBeVisible();
});

test('the owner sees errors, requests and queues on the operations page', async ({ page }) => {
    await signInAsOwner(page);
    await page.goto('/admin/drift');
    await expect(page.getByRole('cell', { name: '/org/:slug/submissions' })).toBeVisible({ timeout: 60000 });
    await expect(page.getByText('Digipost-brev som venter')).toBeVisible();
    await expect(page.getByText('180 MB')).toBeVisible();
});
