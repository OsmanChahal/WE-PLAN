/**
 * Sends the notifications that are due. The database calls it, see 0007_schedule.sql.
 * "POST ?setup" stores this function's own address and creates the notification keys
 * once. Repeating it changes nothing, so it is safe to leave open.
 */
import { buildMessage, type DueNotification } from './messages.ts';
import {
  createVapidKeys,
  sendPush,
  type PushSubscriptionKeys,
  type VapidKeys,
} from './webpush.ts';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};

const contact = 'https://github.com/OsmanChahal/WE-PLAN';
const projectUrl = Deno.env.get('SUPABASE_URL') ?? '';

function serverKey(): string {
  // Newer projects provide a JSON object of keys, older ones a single key.
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<
    string,
    string
  >;
  return keys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

async function callDatabase<T>(name: string, args: object = {}): Promise<T> {
  const key = serverKey();
  const headers: Record<string, string> = {
    apikey: key,
    'content-type': 'application/json',
  };
  // Only the older key type is a token.
  if (key.startsWith('ey')) headers.authorization = `Bearer ${key}`;
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`${name} failed with ${response.status}: ${body}`);
  return (body ? JSON.parse(body) : null) as T;
}

interface NotifyConfig {
  notify_secret: string;
  vapid_public_key: string | null;
  vapid_private_jwk: JsonWebKey | null;
}

const reply = (status: number, body: object) => Response.json(body, { status });

async function setup(): Promise<Response> {
  const keys = await createVapidKeys();
  await callDatabase('setup_notify', {
    url: `${projectUrl}/functions/v1/notify`,
    public_key: keys.publicKey,
    private_jwk: keys.privateJwk,
  });
  return reply(200, { ready: true });
}

async function sendDue(request: Request): Promise<Response> {
  const config = await callDatabase<NotifyConfig>('get_notify_config');
  if (request.headers.get('x-notify-secret') !== config.notify_secret) {
    return reply(401, { error: 'wrong secret' });
  }
  if (!config.vapid_public_key || !config.vapid_private_jwk) {
    return reply(409, { error: 'run setup first' });
  }
  const keys: VapidKeys = {
    publicKey: config.vapid_public_key,
    privateJwk: config.vapid_private_jwk,
  };

  const due = await callDatabase<
    (DueNotification & { subscriptions: PushSubscriptionKeys[] })[]
  >('claim_notifications', { secret: config.notify_secret });

  const gone = new Set<string>();
  const count = { sent: 0, gone: 0, failed: 0 };
  await Promise.all(
    due.flatMap((notification) => {
      const message = JSON.stringify(buildMessage(notification));
      const ttlSeconds = notification.kind === 'reminder' ? 30 * 60 : 12 * 60 * 60;
      return notification.subscriptions.map(async (subscription) => {
        const result = await sendPush(subscription, message, keys, {
          contact,
          ttlSeconds,
        });
        count[result]++;
        if (result === 'gone') gone.add(subscription.endpoint);
      });
    }),
  );
  if (gone.size > 0)
    await callDatabase('forget_push_endpoints', { endpoints: [...gone] });
  return reply(200, count);
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return reply(405, { error: 'use POST' });
  try {
    return new URL(request.url).searchParams.has('setup')
      ? await setup()
      : await sendDue(request);
  } catch (error) {
    console.error(error);
    return reply(500, { error: 'failed' });
  }
});
