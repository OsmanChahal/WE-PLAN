import { describe, expect, it, vi } from 'vitest';
import {
  createVapidKeys,
  encryptPayload,
  fromBase64Url,
  isPushService,
  sendPush,
  toBase64Url,
  vapidHeader,
} from '../../supabase/functions/notify/webpush.ts';

const curve = { name: 'ECDH', namedCurve: 'P-256' };
const receiver = {
  p256dh:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};

it('encrypts exactly like the example in RFC 8291', async () => {
  const publicKey = fromBase64Url(
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  );
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: toBase64Url(publicKey.slice(1, 33)),
      y: toBase64Url(publicKey.slice(33)),
      d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    },
    curve,
    false,
    ['deriveBits'],
  );
  const encrypted = await encryptPayload(
    'When I grow up, I want to be a watermelon',
    receiver,
    {
      keys: {
        privateKey,
        publicKey: await crypto.subtle.importKey('raw', publicKey, curve, true, []),
      },
      salt: fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw'),
    },
  );
  expect(toBase64Url(encrypted)).toBe(
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  );
});

it('signs an identification token that its public key verifies', async () => {
  const keys = await createVapidKeys();
  const header = await vapidHeader(
    'https://web.push.apple.com/abc',
    keys,
    'https://example.com',
    0,
  );
  const [, token = '', key = ''] = /^vapid t=(.+), k=(.+)$/.exec(header) ?? [];
  const [head = '', claims = '', signature = ''] = token.split('.');
  expect(JSON.parse(atob(claims))).toEqual({
    aud: 'https://web.push.apple.com',
    exp: 43200,
    sub: 'https://example.com',
  });
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const verified = await crypto.subtle.verify(
    algorithm,
    await crypto.subtle.importKey('raw', fromBase64Url(key), algorithm, false, [
      'verify',
    ]),
    fromBase64Url(signature),
    new TextEncoder().encode(`${head}.${claims}`),
  );
  expect(verified).toBe(true);
});

it.each([
  ['https://fcm.googleapis.com/fcm/send/abc', true],
  ['https://web.push.apple.com/abc', true],
  ['https://updates.push.services.mozilla.com/wpush/v2/abc', true],
  ['http://fcm.googleapis.com/abc', false],
  ['https://fcm.googleapis.com:8443/abc', false],
  ['https://evil.example/fcm.googleapis.com', false],
  ['https://evilpush.apple.com/abc', false],
  ['https://169.254.169.254/latest', false],
  ['not an address', false],
])('decides whether %s is a real push service', (endpoint, expected) => {
  expect(isPushService(endpoint)).toBe(expected);
});

describe('sending', () => {
  const send = async (statuses: number[], endpoint = 'https://web.push.apple.com/a') => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(null, { status: statuses.shift() ?? 500 }),
    );
    const result = await sendPush(
      { ...receiver, endpoint },
      'hi',
      await createVapidKeys(),
      {
        contact: 'https://example.com',
        ttlSeconds: 60,
        fetch: fetchMock,
      },
    );
    return { result, calls: fetchMock.mock.calls.length };
  };

  it('reports success, and forgets phones that removed the app', async () => {
    expect(await send([201])).toEqual({ result: 'sent', calls: 1 });
    expect(await send([410])).toEqual({ result: 'gone', calls: 1 });
  });

  it('retries temporary problems but not refusals', async () => {
    expect(await send([503, 201])).toEqual({ result: 'sent', calls: 2 });
    expect(await send([500, 500, 500])).toEqual({ result: 'failed', calls: 3 });
    expect(await send([403])).toEqual({ result: 'failed', calls: 1 });
  });

  it('never contacts an address that is not a push service', async () => {
    expect(await send([201], 'https://evil.example/a')).toEqual({
      result: 'gone',
      calls: 0,
    });
  });
});
