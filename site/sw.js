// Retires the old service worker that served the CRM from /rekordo/ before it moved to /rekordo/app/.
// Browsers that still have it installed fetch this file, replace the old worker with this one,
// and this one clears the old cache, unregisters itself and reloads the open pages.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const scope = self.registration.scope; // e.g. https://user.github.io/rekordo/
    for (const name of await caches.keys()) {
      if (name.endsWith(scope)) await caches.delete(name); // only the old precache, not the app's or other sites'
    }
    await self.registration.unregister();
    const pages = await self.clients.matchAll({ type: "window" });
    for (const page of pages) page.navigate(scope).catch(() => {});
  })());
});
