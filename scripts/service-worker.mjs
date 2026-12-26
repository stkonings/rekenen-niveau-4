/** Writes dist/sw.js after the web build: it keeps every file of this build on the device, so that the app opens without a connection.
 *  Each file is stored only if it matches its hash. A half-published update therefore fails as a whole, and the old version stays in use. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const names = readdirSync(dist, { recursive: true }).map(String).filter(n => n !== 'sw.js' && statSync(join(dist, n)).isFile()).map(n => n.replaceAll('\\', '/')).sort();
for (const needed of ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']) if (!names.includes(needed)) throw new Error(`${needed} ontbreekt in dist`);

const files = names.map(n => [n === 'index.html' ? './' : `./${n}`, 'sha256-' + createHash('sha256').update(readFileSync(join(dist, n))).digest('base64')]);
const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);

writeFileSync(join(dist, 'sw.js'), `const NAME = 'rekenen-niveau-4-', CACHE = NAME + '${version}';
const FILES = ${JSON.stringify(files, null, 2)};

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(([url, integrity]) => new Request(url, { cache: 'reload', integrity })));
  await self.skipWaiting();
})()));

// Other sites under the same address share this storage, so only caches of this app are removed.
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(NAME) && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(e.request.mode === 'navigate' ? './' : e.request) ?? fetch(e.request);
  })());
});
`);
console.log(`dist/sw.js: version ${version}, ${files.length} files`);
