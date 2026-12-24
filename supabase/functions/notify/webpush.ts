/**
 * Web Push sending (RFC 8291 encryption and RFC 8292 identification) with the
 * standard WebCrypto API, so it needs no library.
 */

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  publicKey: string;
  privateJwk: JsonWebKey;
}

type Bytes = Uint8Array<ArrayBuffer>;

const encoder = new TextEncoder();
const curve = { name: 'ECDH', namedCurve: 'P-256' } as const;

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

export function fromBase64Url(text: string): Bytes {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Bytes {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

async function hkdf(
  salt: Bytes,
  secret: Bytes,
  info: Bytes,
  length: number,
): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** The sender key and salt are random. Tests pass fixed ones to match the RFC. */
export async function encryptPayload(
  payload: string,
  subscription: Pick<PushSubscriptionKeys, 'p256dh' | 'auth'>,
  sender?: { keys: CryptoKeyPair; salt: Bytes },
): Promise<Bytes> {
  const keys =
    sender?.keys ??
    ((await crypto.subtle.generateKey(curve, true, ['deriveBits'])) as CryptoKeyPair);
  const salt = sender?.salt ?? crypto.getRandomValues(new Uint8Array(16));

  const receiverPublic = fromBase64Url(subscription.p256dh);
  const senderPublic = new Uint8Array(
    await crypto.subtle.exportKey('raw', keys.publicKey),
  );
  const receiverKey = await crypto.subtle.importKey(
    'raw',
    receiverPublic,
    curve,
    false,
    [],
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: receiverKey },
      keys.privateKey,
      256,
    ),
  );

  const keyMaterial = await hkdf(
    fromBase64Url(subscription.auth),
    sharedSecret,
    concat(encoder.encode('WebPush: info\0'), receiverPublic, senderPublic),
    32,
  );
  const contentKey = await hkdf(
    salt,
    keyMaterial,
    encoder.encode('Content-Encoding: aes128gcm\0'),
    16,
  );
  const nonce = await hkdf(
    salt,
    keyMaterial,
    encoder.encode('Content-Encoding: nonce\0'),
    12,
  );

  const aesKey = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, [
    'encrypt',
  ]);
  // The trailing 2 marks the last, and only, record.
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    aesKey,
    concat(encoder.encode(payload), new Uint8Array([2])),
  );
  const recordSize = new Uint8Array([0, 0, 16, 0]);
  return concat(
    salt,
    recordSize,
    new Uint8Array([senderPublic.length]),
    senderPublic,
    new Uint8Array(encrypted),
  );
}

const signing = { name: 'ECDSA', namedCurve: 'P-256' } as const;

export async function createVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey(signing, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  return {
    publicKey: toBase64Url(
      new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)),
    ),
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

export async function vapidHeader(
  endpoint: string,
  keys: VapidKeys,
  contact: string,
  now = Date.now(),
): Promise<string> {
  const encode = (value: unknown) => toBase64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = [
    encode({ typ: 'JWT', alg: 'ES256' }),
    encode({
      aud: new URL(endpoint).origin,
      exp: Math.floor(now / 1000) + 12 * 60 * 60,
      sub: contact,
    }),
  ].join('.');
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, signing, false, [
    'sign',
  ]);
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    encoder.encode(unsigned),
  );
  const token = `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
  return `vapid t=${token}, k=${keys.publicKey}`;
}

const pushHosts = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
];

/**
 * Addresses come from people's browsers, so only real push services are contacted.
 * Otherwise anyone could make the server send requests to any address.
 */
export function isPushService(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.port === '' &&
    pushHosts.some((host) =>
      host.startsWith('.') ? url.hostname.endsWith(host) : url.hostname === host,
    )
  );
}

/** 'gone' means the phone removed the app, so the address should be forgotten. */
export type SendResult = 'sent' | 'gone' | 'failed';

export async function sendPush(
  subscription: PushSubscriptionKeys,
  payload: string,
  keys: VapidKeys,
  options: { contact: string; ttlSeconds: number; fetch?: typeof fetch },
): Promise<SendResult> {
  if (!isPushService(subscription.endpoint)) return 'gone';
  const send = options.fetch ?? fetch;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    try {
      const response = await send(subscription.endpoint, {
        method: 'POST',
        headers: {
          authorization: await vapidHeader(subscription.endpoint, keys, options.contact),
          'content-encoding': 'aes128gcm',
          'content-type': 'application/octet-stream',
          ttl: String(options.ttlSeconds),
          urgency: 'high',
        },
        body: await encryptPayload(payload, subscription),
      });
      await response.body?.cancel();
      if (response.ok) return 'sent';
      if (response.status === 404 || response.status === 410) return 'gone';
      if (response.status < 500 && response.status !== 429) return 'failed';
    } catch {
      // A network problem. Try again.
    }
  }
  return 'failed';
}
