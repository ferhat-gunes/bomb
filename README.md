# BOMB

Klasik Bomberman mekaniklerine dayanan, **60 FPS** akıcılığında, düşük gecikmeli, **Cloudflare Workers + Durable Objects** altyapılı gerçek zamanlı çok oyunculu ve **offline PWA** destekli web oyunu.

## Özellikler
- **10 Benzersiz Piksel Karakter (`studio_64`, `topdown4`):** Blaze, Frost, Terra, Volt, Shadow, Steel, Coral, Ember, Jade, Nova (4 yöne yürüyüş, bekleme ve zafer/elenme animasyonları).
- **3 Farklı Harita Teması:** Klasik Arena (`13×11`), Orta Çağ Kalesi (`19×15`), Volkanik Laboratuvar (`23×17`) — güvenli 2 karelik L doğuş köşeleri ve son 30 saniyede spiral **Sudden Death**.
- **Oynanış & Efektler:** Köşe kaydırma, zincirleme patlamalar, bomba tekmeleme, 5 güçlendirme, `patch-gg/pixelfx` piksel VFX, Web Audio 8-bit ses efektleri, dinamik smooth-lerp kamera ve izleyici kamerası.
- **Akıllı Bot AI (3 Zorluk):** Kolay / Orta / Zor seviyelerinde BFS güvenli kaçış ve self-trap önleme.
- **Çok Oyunculu (Durable Objects):** `LobbyRegistry` canlı lobi listesi + `GameRoom` 20 Hz sunucu-otoriter simülasyon, WebSocket Hibernation, 10 sn reconnect koruması, istemci prediction & interpolation.
- **Tam Offline PWA:** `manifest.json` ve Service Worker ile **Bota Karşı** modu internetsiz oynanabilir; mobilde dinamik sanal joystick + başparmak bomba butonu (`navigator.vibrate(25)`).

## Proje Yapısı
- `packages/shared` — Ortak sabitler, tipler, harita üreteci, fizik/çarpışma, patlama motoru, Bot AI ve Vitest birim testleri.
- `apps/web` — Vite + React + TypeScript + saf HTML5 Canvas 2D oyun motoru ve PWA.
- `apps/worker` — Cloudflare Workers + SQLite Durable Objects (`LobbyRegistry`, `GameRoom`) ve static assets sunumu.

## Geliştirme & Test
```bash
npm install
npm run test       # packages/shared birim testleri
npm run typecheck  # Tüm çalışma alanları TypeScript kontrolü
npm run build      # Paylaşımlı paket + Vite PWA derlemesi
npm run dev:worker # Yerel Cloudflare Worker + UI (http://127.0.0.1:8787)
```

## Yayınlama (Cloudflare Workers)
```bash
npm run deploy
```
