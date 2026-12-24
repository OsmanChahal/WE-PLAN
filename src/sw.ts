/// <reference lib="webworker" />
/** Runs in the background: opens the app without a connection and shows notifications. */
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import type { PushMessage } from '../supabase/functions/notify/messages.ts';

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  // The person tapped "Update".
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

const { scope } = self.registration;

function readMessage(data: PushMessageData | null): Partial<PushMessage> {
  try {
    return (data?.json() ?? {}) as Partial<PushMessage>;
  } catch {
    return {};
  }
}

self.addEventListener('push', (event) => {
  // Phones stop delivering to an app that receives a message without showing it.
  const { title = 'WE PLAN', body, path = '/', tag, lang, dir } = readMessage(event.data);
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      lang,
      dir,
      icon: `${scope}icon-192.png`,
      badge: `${scope}badge.png`,
      data: { path },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { path } = event.notification.data as { path: string };
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const open = windows.find((client) => client.url.startsWith(scope));
      if (open) {
        await open.focus();
        open.postMessage({ path });
      } else {
        await self.clients.openWindow(`${scope}#${path}`);
      }
    })(),
  );
});
