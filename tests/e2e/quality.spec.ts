import AxeBuilder from '@axe-core/playwright';
import { expect, shareRoom, test, today } from './people';

for (const language of ['en', 'ar'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`every page is accessible and fits the screen (${language}, ${theme})`, async ({
      person,
    }) => {
      const osman = await person('Osman', { language });
      const sami = await person('Sami');
      const room = await shareRoom(osman, sami);
      const { page, id, api } = osman;
      await api
        .from('tasks')
        .insert(
          (['blue', 'red', 'yellow', 'green', 'pink'] as const).map((color, i) => ({
            owner_id: id,
            title: `Task ${color} with quite a long name to wrap`,
            description: 'Some notes about it',
            emoji: '🎨',
            color,
            due_date: today(),
            due_time: `1${i}:00`,
            progress: i * 25,
            is_private: i === 1,
          })),
        )
        .throwOnError();
      await page.evaluate(
        (choice) => localStorage.setItem('we-plan:theme', choice),
        theme,
      );
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute(
        'dir',
        language === 'ar' ? 'rtl' : 'ltr',
      );

      const problems: string[] = [];
      for (const path of [
        '/',
        `/day/${today()}`,
        '/tasks',
        '/rooms',
        '/rooms/new',
        `/rooms/${room}`,
        `/rooms/${room}/edit`,
        '/workout',
        '/workout/setup',
        '/workout/exercises/plank',
        '/settings',
      ]) {
        await page.goto(`#${path}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.locator('.animate-pulse')).toHaveCount(0);
        const { violations } = await new AxeBuilder({ page }).analyze();
        problems.push(
          ...violations.flatMap(({ id: rule, nodes }) =>
            nodes.map((node) => `${path} ${rule}: ${node.html.slice(0, 160)}`),
          ),
        );
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) problems.push(`${path} is ${overflow}px too wide`);
      }

      await page.goto(`#/day/${today()}`);
      await page.getByRole('button', { name: /Task red/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(400);
      const { violations } = await new AxeBuilder({ page }).analyze();
      problems.push(...violations.map((rule) => `editor ${rule.id}: ${rule.help}`));
      expect(problems).toEqual([]);
    });
  }
}

test('shows notifications, and keeps the page that a tap should open', async ({
  person,
}) => {
  const { page } = await person('Osman');
  await page.context().grantPermissions(['notifications']);
  await page.evaluate(() => navigator.serviceWorker.ready);

  const devtools = await page.context().newCDPSession(page);
  const registration = new Promise<string>((resolve) => {
    devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const found = registrations.find(({ scopeURL }) => scopeURL.includes('WE-PLAN'));
      if (found) resolve(found.registrationId);
    });
  });
  await devtools.send('ServiceWorker.enable');
  await devtools.send('ServiceWorker.deliverPushMessage', {
    origin: new URL(page.url()).origin,
    registrationId: await registration,
    data: JSON.stringify({
      title: 'Today in Us',
      body: 'Sami: 3 of 4 done (75%)',
      path: '/rooms',
      tag: 'daily',
    }),
  });
  const shown = () =>
    page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return (await ready.getNotifications()).map(({ title, body, data }) => ({
        title,
        body,
        path: (data as { path: string }).path,
      }));
    });
  await expect
    .poll(shown)
    .toEqual([{ title: 'Today in Us', body: 'Sami: 3 of 4 done (75%)', path: '/rooms' }]);
});

test('opens without a connection and says so', async ({ person }) => {
  const { page } = await person('Osman');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first visit installs the app, the second one runs from the phone.
  await page.reload();
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByText('You are offline')).toBeVisible();
  await expect(page.getByText('No connection')).toBeVisible();
  await page.context().setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(/Good .*, Osman!/)).toBeVisible();
});

test('the first screen explains the app before signing in', async ({ page }) => {
  await page.goto('?join=ABCD2345');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(page.getByText('ABCD-2345')).toBeVisible();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
});

test('a failed Google sign-in is explained', async ({ page }) => {
  await page.goto('?error=access_denied&error_description=The+user+said+no');
  await expect(page.getByText("Signing in didn't work")).toBeVisible();
  expect(page.url()).not.toContain('error');
});
