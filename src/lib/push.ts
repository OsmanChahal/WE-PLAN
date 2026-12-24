import { supabase } from './supabase';

export type PushState = 'unsupported' | 'needs-install' | 'off' | 'blocked' | 'on';

const supported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function getPushState(
  ios: boolean,
  standalone: boolean,
): Promise<PushState> {
  // On iPhones notifications exist only after "Add to Home Screen".
  if (!supported()) return ios && !standalone ? 'needs-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  return (await currentSubscription()) ? 'on' : 'off';
}

function decodeKey(key: string): Uint8Array<ArrayBuffer> {
  const binary = atob(key.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function sameBytes(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  const bytes = new Uint8Array(a);
  return b.every((value, i) => value === bytes[i]);
}

async function registerPhone(): Promise<void> {
  const { data: key, error } = await supabase.rpc('get_push_public_key');
  if (error) throw error;
  if (!key) throw new Error('Notifications are not set up on the server');
  const serverKey = decodeKey(key);

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameBytes(subscription.options.applicationServerKey, serverKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: serverKey,
  });

  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('Incomplete address');
  const saved = await supabase.rpc('save_push_subscription', {
    endpoint,
    p256dh: keys.p256dh,
    auth_key: keys.auth,
  });
  if (saved.error) throw saved.error;
}

/** Must be called from a tap, because iPhones refuse to ask otherwise. */
export async function turnOnPush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';
  await registerPhone();
  return 'on';
}

/** Phones change their push address now and then, so save it again on every start. */
export async function refreshPush(): Promise<void> {
  if (!supported() || Notification.permission !== 'granted') return;
  if (await currentSubscription()) await registerPhone();
}

/** Stops notifications on this phone, for example before signing out. */
export async function forgetThisPhone(): Promise<void> {
  if (!supported()) return;
  try {
    const subscription = await currentSubscription();
    if (!subscription) return;
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', subscription.endpoint);
    await subscription.unsubscribe();
  } catch {
    // Signing out matters more. The server forgets the address when it stops working.
  }
}
