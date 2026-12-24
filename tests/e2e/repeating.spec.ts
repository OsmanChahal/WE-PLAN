import AxeBuilder from '@axe-core/playwright';
import { addDays, formatDate } from '../../src/lib/dates';
import { expect, shareRoom, test, today } from './people';

test('a daily task: one day, all days ahead, and stopping', async ({ person }) => {
  const [osman, sami] = await Promise.all([person('Osman'), person('Sami')]);
  await shareRoom(osman, sami);
  const { page } = osman;
  const tomorrow = addDays(today(), 1);
  const later = addDays(today(), 2);
  const goTo = (day: string) => page.goto(`#/day/${day}`);
  const dialog = page.getByRole('dialog');
  const task = (name: string) => page.getByRole('button', { name: new RegExp(name) });

  // Create it, and check the open form for accessibility.
  await goTo(today());
  await page.getByRole('button', { name: 'Add task' }).first().click();
  await dialog.getByLabel('Task', { exact: true }).fill('Read');
  await dialog.getByText('Chosen days').click();
  await page.waitForTimeout(400);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
  await dialog.getByText('Every day').click();
  await dialog.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Repeats every day')).toBeVisible();

  // The friend sees tomorrow too. Ticking today leaves tomorrow open.
  await sami.page.goto(`#/day/${tomorrow}?person=${osman.id}`);
  await expect(sami.page.getByRole('button', { name: /Read/ })).toContainText('To-Do');
  await page.getByRole('checkbox', { name: 'Read: done' }).click();
  await expect(task('Read')).toContainText('Done');
  await goTo(tomorrow);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    formatDate(tomorrow, 'en'),
  );
  await expect(task('Read')).toContainText('To-Do');

  // Change only tomorrow.
  await task('Read').click();
  await dialog.getByLabel('Task', { exact: true }).fill('Read more');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Only this day' }).click();
  await expect(task('Read more')).toBeVisible();
  await goTo(later);
  await expect(task('Read')).not.toContainText('Read more');

  // Change the day after, and everything ahead.
  await task('Read').click();
  await dialog.getByLabel('Task', { exact: true }).fill('Write');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'This and all future days' }).click();
  await expect(task('Write')).toBeVisible();
  await goTo(addDays(today(), 30));
  await expect(task('Write')).toBeVisible();
  await goTo(tomorrow);
  await expect(task('Read more')).toBeVisible();

  // Only today counts on the home page and in the list.
  await page.goto('#/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('1 task');
  await page.goto('#/tasks');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);

  // Stop it on the later day. That day stays, without the repeat.
  await goTo(later);
  await task('Write').click();
  await dialog.getByText('Never').click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Stop repeating' }).click();
  await expect(page.getByText('It no longer repeats')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Repeats' })).toHaveCount(0);
  await goTo(addDays(today(), 3));
  await expect(page.getByText('A free day')).toBeVisible();
});

test('deleting this and all future days', async ({ person }) => {
  const { page, api } = await person('Osman', { language: 'ar' });
  await api
    .rpc('save_task_series', {
      rule: {
        title: 'Water',
        color: 'green',
        is_private: false,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        due_date: today(),
      },
    })
    .throwOnError();
  const tomorrow = addDays(today(), 1);
  await page.goto(`#/day/${tomorrow}`);
  await page.getByRole('button', { name: /Water/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
  await page.getByRole('button', { name: 'هذا اليوم وكل الأيام القادمة' }).click();
  await expect(page.getByText('يوم بلا مهام')).toBeVisible();
  const { data } = await api.from('tasks').select('due_date').throwOnError();
  expect(data).toEqual([{ due_date: today() }]);
});
