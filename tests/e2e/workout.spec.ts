import { expect, test } from './people';

test('answers become a plan, and a workout can be done to the end', async ({
  person,
}) => {
  const { page } = await person('Osman', { path: '#/workout' });
  await expect(page.getByRole('img', { name: 'Animation: Jumping jack' })).toBeAttached();
  await page.getByRole('link', { name: 'Create my plan' }).click();

  const next = page.getByRole('button', { name: 'Next' });
  await expect(next).toBeDisabled();
  await page.getByText('Strong abs').click();
  await page.getByText('Better fitness').click();
  await next.click();
  await page.getByText('At home').click();
  await page.getByText('Mat', { exact: true }).click();
  await next.click();
  await page.getByText('Just starting').click();
  await next.click();
  for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
    await page.getByText(day).click();
  }
  await page.getByText('Saturday').click();
  await page.getByText('Sunday').click();
  await next.click();
  await page.getByText('15 minutes').click();
  await next.click();
  await page.getByText('Knees').click();
  await page.getByRole('button', { name: 'Create plan' }).click();

  await expect(page.getByText('0 of 28 done')).toBeVisible();
  await page.getByRole('link', { name: /Open workout/ }).click();
  await expect(page.getByRole('link', { name: 'Start workout' })).toBeVisible();
  const count = await page.getByRole('main').getByRole('listitem').count();
  expect(count).toBeGreaterThan(4);
  // Squats strain the knees.
  await expect(page.getByText('Squat', { exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Start workout' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('counter')).toHaveText('0:40');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('counter')).not.toHaveText('0:40');
  await page.getByRole('button', { name: 'Set done' }).click();
  await expect(page.getByText('Rest. Coming up:')).toBeVisible();
  await page.getByRole('button', { name: 'Skip rest' }).click();
  await expect(page.getByText(`2 / ${count}`)).toBeVisible();

  // Leaving and coming back continues at the same exercise.
  await page.getByRole('button', { name: 'Leave workout' }).click();
  await page.reload();
  await page.getByRole('link', { name: 'Continue workout' }).click();
  await expect(page.getByText(`2 / ${count}`)).toBeVisible();
  for (let i = 2; i <= count; i++) {
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: 'Great work!' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('1 of 28 done')).toBeVisible();

  // The workout is an ordinary task too.
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: /Abs and core/ })).toContainText('100%');
});
