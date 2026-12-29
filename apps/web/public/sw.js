const CACHE_NAME = "bomb-pwa-v6";

const CHAR_IDS = [
  "blaze",
  "frost",
  "terra",
  "volt",
  "shadow",
  "steel",
  "coral",
  "ember",
  "jade",
  "nova",
];
const MAP_IDS = ["classic", "castle", "volcanic"];
const TILE_NAMES = ["floor_a", "floor_b", "wall", "destructible", "sudden_death"];
const FX_NAMES = [
  "explosion_tiles",
  "fuse_spark",
  "blast_impact",
  "block_shatter",
  "pickup_sparkle",
  "shield_loop",
  "shield_break",
  "elimination_poof",
];

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/assets/icons/icon-180.png",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/assets/icons/icon-maskable-512.png",
  "/assets/props/bomb.png",
  "/assets/props/powerups.png",
  "/assets/ui/bg_title.png",
  "/assets/ui/bg_lobby.png",
  "/assets/ui/bg_select.png",
  "/assets/ui/ui_logo.png",
  "/assets/ui/map_classic.png",
  "/assets/ui/map_castle.png",
  "/assets/ui/map_volcanic.png",
  "/assets/fx/manifest.json",
  ...CHAR_IDS.flatMap((id) => [
    `/assets/characters/${id}/walk.png`,
    `/assets/characters/${id}/idle.png`,
    `/assets/characters/${id}/emotes.png`,
  ]),
  ...MAP_IDS.flatMap((m) => TILE_NAMES.map((t) => `/assets/tiles/${m}/${t}.png`)),
  ...FX_NAMES.flatMap((f) => [`/assets/fx/${f}.png`, `/assets/fx/${f}.json`]),
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/") || caches.match("/index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
