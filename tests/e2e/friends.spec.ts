import { expect, shareRoom, test, today } from './people';

test('a new person sets up, creates a room and adds a friend', async ({ person }) => {
  const osman = await person('Osman', { onboarded: false });
  await expect(osman.page.getByRole('heading', { name: 'Welcome!' })).toBeVisible();
  await expect(osman.page.getByLabel('Your name')).toHaveValue('Osman');
  await osman.page.getByText('Man', { exact: true }).click();
  await osman.page.getByRole('button', { name: "Let's go" }).click();

  await osman.page.getByRole('link', { name: 'Create a room' }).click();
  await osman.page.getByRole('link', { name: 'Create a room' }).click();
  await osman.page.getByLabel('Room name').fill('The two of us');
  await osman.page.getByLabel('Send at').fill('22:15');
  await osman.page.getByLabel('Day', { exact: true }).selectOption('Friday');
  await osman.page.getByRole('button', { name: 'Create a room' }).click();
  await expect(osman.page.getByText('Every day at 10:15 PM')).toBeVisible();
  await expect(osman.page.getByText('Every Friday at 8:00 PM')).toBeVisible();
  const code = await osman.page.getByTestId('invite-code').innerText();

  // The friend follows the link before the first questions, and the code is kept.
  const sami = await person('Sami', {
    onboarded: false,
    path: `?join=${code.replace('-', '')}`,
  });
  await sami.page.getByText('Man', { exact: true }).click();
  await sami.page.getByRole('button', { name: "Let's go" }).click();
  await expect(sami.page.getByLabel('Invite code')).toHaveValue(code);
  await sami.page.getByRole('button', { name: 'Join room' }).click();
  await expect(sami.page.getByRole('heading', { name: 'The two of us' })).toBeVisible();

  // It appears on the first phone without reloading.
  await expect(osman.page.getByRole('link', { name: /Sami/ })).toBeVisible();
});

test('a wrong code is explained', async ({ person }) => {
  const { page } = await person('Osman', { path: '#/rooms' });
  await page.getByLabel('Invite code').fill('wrong234');
  await page.getByRole('button', { name: 'Join room' }).click();
  await expect(page.getByText("That code doesn't match any room")).toBeVisible();
});

test('friends see each other’s day live, react, and never see private tasks', async ({
  person,
}) => {
  const [osman, sami] = await Promise.all([person('Osman'), person('Sami')]);
  await shareRoom(osman, sami);
  await sami.page.goto(`#/day/${today()}?person=${osman.id}`);
  await expect(sami.page.getByText('Osman has no shared tasks')).toBeVisible();

  await osman.page.getByRole('button', { name: 'Add task' }).last().click();
  const editor = osman.page.getByRole('dialog', { name: 'Add task' });
  await editor.getByLabel('Task', { exact: true }).fill('Team meeting');
  await editor.getByLabel('Time').fill('10:00');
  await editor.getByLabel('Reminder').selectOption('10 minutes before');
  await editor.getByLabel('🙌').check({ force: true });
  await editor.getByRole('button', { name: 'Add task' }).click();
  await expect(editor).toBeHidden();

  const shared = sami.page.getByRole('button', { name: /Team meeting/ });
  await expect(shared).toBeVisible();
  await expect(sami.page.getByRole('checkbox', { name: /Team meeting/ })).toHaveCount(0);
  await shared.click();
  const viewer = sami.page.getByRole('dialog', { name: /Team meeting/ });
  await viewer.getByRole('button', { name: '🔥' }).click();
  await expect(viewer.getByRole('button', { name: '🔥' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await viewer.getByRole('button', { name: 'Close' }).click();

  await osman.page.goto(`#/day/${today()}`);
  await expect(osman.page.getByRole('img', { name: '1 reaction' })).toBeVisible();
  await osman.page.getByRole('checkbox', { name: 'Team meeting: done' }).click();
  await expect(shared).toContainText('Done');

  // Making it private removes it from the friend's open screen.
  await osman.page.getByRole('button', { name: /Team meeting/ }).click();
  await osman.page.getByText('Keep private').click();
  await osman.page.getByRole('button', { name: 'Save' }).click();
  await expect(shared).toBeHidden();
  await expect(osman.page.getByRole('button', { name: /Team meeting/ })).toBeVisible();
});

test('progress, search and deleting', async ({ person }) => {
  const { page, id, api } = await person('Osman');
  await api
    .from('tasks')
    .insert([
      { owner_id: id, title: 'Buy 100% juice', due_date: today() },
      { owner_id: id, title: 'Read a book', due_date: today() },
    ])
    .throwOnError();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2 tasks');

  await page.getByRole('button', { name: /Read a book/ }).click();
  await page.getByRole('slider').fill('50');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /Read a book/ })).toContainText('50%');

  // Going to another page closes an open panel.
  await page.getByRole('button', { name: /Read a book/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goto('#/rooms');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('#/');

  // A percent sign must be searched for as it is.
  await page.getByRole('searchbox').fill('100%');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByRole('button', { name: /Buy 100% juice/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Read a book/ })).toBeHidden();

  await page.getByRole('button', { name: /Buy 100% juice/ }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page
    .getByRole('dialog', { name: 'Delete this task?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('No tasks found')).toBeVisible();
});

test('leaving a room and deleting the account', async ({ person }) => {
  const [osman, sami] = await Promise.all([person('Osman'), person('Sami')]);
  const room = await shareRoom(osman, sami);
  await sami.page.goto(`#/rooms/${room}`);
  await sami.page.getByRole('button', { name: 'Leave room' }).click();
  await sami.page.getByRole('dialog').getByRole('button', { name: 'Leave room' }).click();
  await expect(sami.page.getByText('No rooms yet')).toBeVisible();

  await sami.page.goto('#/settings');
  await sami.page.getByRole('button', { name: 'Delete account' }).click();
  await sami.page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete account' })
    .click();
  await expect(
    sami.page.getByRole('button', { name: 'Continue with Google' }),
  ).toBeVisible();
});
