// SHA-256 dos arquivos finais gerados por npm run sync:ffmpeg.
const assets = new Map([
  ["/ffmpeg/ffmpeg-core.js", "sha256-Z6SPEWRfhUOfP95PIRkELBazdLkQIGt6eiTzQuKNyuM="],
  ["/ffmpeg/ffmpeg-core.wasm", "sha256-n1eUelvVMNjwDFs/LLKjSS+qfl2CMxU0LWqGVtCmt7c="],
  ["/ffmpeg/classes.js", "sha256-eoKciYvbw6iAZlKlUC2RAReM5OmIosULOrwTBs5PyRk="],
  ["/ffmpeg/utils.js", "sha256-jC4OFkRfjToKy7gS8sYFQaksiO0L+f/pbFLn+2yLHXI="],
  ["/ffmpeg/worker.js", "sha256-/v8KyTfqIl6Zfh+umXp0+LjVckI6Um2lnrVmJLHzzec="],
  ["/ffmpeg/const.js", "sha256-JKftTbYgotIz1BbCpdQs7OHGNg8LV+m5pVhz0tz1IgY="],
  ["/ffmpeg/errors.js", "sha256-YZMQ1+9f5f76CjGSfbhit8KRcTz+9NcXU/qKr9GPTbY="],
]);
const prefix = "quadcut-ffmpeg-";
const version = prefix + [...assets.values()].map(hash => hash.slice(7, 19)).join("-");

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version)
        .map(key => caches.delete(key)));
    } catch {
      // O navegador pode restringir o armazenamento em modo privado.
    }
    await self.clients.claim();
  })());
});

async function loadAsset(event, path, integrity) {
  let cache;
  try {
    cache = await caches.open(version);
    const cached = await cache.match(path);
    if (cached) return cached;
  } catch {
    // O editor ainda pode funcionar pela rede sem acesso ao CacheStorage.
  }

  // O navegador valida a integridade no fetch, sem copiar o WASM para um ArrayBuffer JS.
  const response = await fetch(path, {
    mode: "same-origin", credentials: "omit", redirect: "error", cache: "no-cache", integrity,
  });
  if (cache && response.status === 200) {
    event.waitUntil(cache.put(path, response.clone()).catch(() => undefined));
  }
  return response;
}

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.mode === "navigate" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.search || url.hash) return;
  const integrity = assets.get(url.pathname);
  if (integrity) event.respondWith(loadAsset(event, url.pathname, integrity));
});
