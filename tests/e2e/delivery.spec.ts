import { expect, test, today } from './people';

test('the timer finds a due reminder and runs the sender', async ({ person }) => {
  // The timer runs once a minute.
  test.setTimeout(100_000);
  const setup = await fetch(`${process.env.LOCAL_API_URL}/functions/v1/notify?setup`, {
    method: 'POST',
  });
  expect(setup.status).toBe(200);

  const { api, id } = await person('Osman');
  const { data: key } = await api.rpc('get_push_public_key').throwOnError();
  expect(key).toMatch(/^[\w-]{87}$/);

  // Not a real push service, so the sender must refuse it and forget the phone. That
  // shows the whole chain ran, without sending anything to the internet.
  await api
    .rpc('save_push_subscription', {
      endpoint: `https://push.invalid/${id}`,
      p256dh: 'key',
      auth_key: 'auth',
    })
    .throwOnError();
  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Riyadh',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
  await api
    .from('tasks')
    .insert({
      owner_id: id,
      title: 'Now',
      due_date: today(),
      due_time: now,
      remind_before: 0,
    })
    .throwOnError();

  const phones = async () =>
    (await api.from('push_subscriptions').select('id').throwOnError()).data.length;
  expect(await phones()).toBe(1);
  await expect.poll(phones, { timeout: 80_000, intervals: [2000] }).toBe(0);
});
