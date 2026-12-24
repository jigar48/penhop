// Keeps the site and its AI models on this device, so it works offline and never downloads them twice.
// It also adds the two headers a browser wants before it lets the AI use more than one processor core.
// It only ever answers GET requests for this site's own files.
const PAGE = __PAGE__, BIG = __BIG__, STORES = { page: "page-__PAGE_MARK__", big: "big-__BIG_MARK__" };
const home = self.registration.scope;

self.addEventListener("install", (e) => {
  const list = ["./", ...PAGE.filter((f) => f !== "index.html")];
  e.waitUntil(caches.open(STORES.page).then((c) => c.addAll(list)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  const old = (names) => names.filter((n) => !Object.values(STORES).includes(n)).map((n) => caches.delete(n));
  e.waitUntil(caches.keys().then((names) => Promise.all(old(names))).then(() => self.clients.claim()));
});

function isolated(response) {
  if (!response.status) return response;
  const headers = new Headers(response.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function answer(request) {
  const page = request.mode === "navigate", url = page ? home : request.url.split(/[?#]/)[0];
  const kept = await caches.match(url);
  if (kept && !page) return isolated(kept);
  try {
    // The page itself comes fresh when there is internet, so updates arrive.
    const fresh = await fetch(request);
    if (fresh.ok && /\/(models|engine)\//.test(url)) {
      const copy = fresh.clone();
      caches.open(STORES.big).then((c) => c.put(url, copy)).catch(() => {});
    }
    return isolated(fresh);
  } catch (err) {
    if (kept) return isolated(kept);
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  if (e.request.method === "GET" && e.request.url.startsWith(home)) e.respondWith(answer(e.request));
});

// The page asks for this once the models are loaded: fetch whatever is still missing for offline use.
self.addEventListener("message", (e) => {
  if (e.data !== "keep") return;
  e.waitUntil(
    (async () => {
      const store = await caches.open(STORES.big);
      for (const f of BIG) if (!(await store.match(home + f))) await store.add(home + f).catch(() => {});
      e.source?.postMessage("kept");
    })(),
  );
});
