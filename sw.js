/* Oração mental — cache do app. Suba o número da versão a cada mudança nos arquivos. */
const CACHE = "oracao-mental-v10";
const ARQUIVOS = [
  "./", "./index.html", "./estilo.css", "./app.js",
  "./manifest.json", "./icone-192.png", "./icone-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* O app é servido do cache; as orações vêm da API do GitHub e nunca passam
   por aqui — pedido de fora, ou que não seja GET, vai direto para a rede. */
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).then(resposta => {
      if (resposta.ok && resposta.type === "basic") {
        const copia = resposta.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
      }
      return resposta;
    }))
  );
});
