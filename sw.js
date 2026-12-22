/* 焙煎ステージ：オフラインでも開けるようにする仕組み（Service Worker）
   ・アプリ本体（index.html）とアイコンをiPadに保存しておく
   ・ネットがつながるときは最新版を取りにいき、保存し直す（3秒待ってもだめなら保存分を使う）
   ・レトロ版のドット文字（Google Fonts）は、一度読み込んだものを保存して使い回す
   ・取り込んだ曲はもともとiPadの中にあるので、ここでは扱わない */
const CACHE = 'roast-stage-v34';
const CORE = ['./', './index.html','./arm.html', './apple-touch-icon.png', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-2.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function withTimeout(p, ms){
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);

  // アプリ本体：まずネット（最新版）、つながらなければ保存分
  if(url.origin === self.location.origin){
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try{
        const res = await withTimeout(fetch(req), 3000);
        if(res && res.ok) cache.put(req, res.clone());
        return res;
      }catch(err){
        const hit = await cache.match(req, {ignoreSearch:true})
          || (req.mode === 'navigate' ? (await cache.match('./index.html')) || (await cache.match('./')) : null);
        if(hit) return hit;
        throw err;
      }
    })());
    return;
  }

  // ドット文字：保存分があればそれを使う
  if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if(hit) return hit;
      const res = await fetch(req);
      if(res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    })());
  }
});
