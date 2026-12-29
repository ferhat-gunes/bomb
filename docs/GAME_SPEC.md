# BOMB — Tam Kapsamlı Oyun Tasarım ve Mühendislik Spesifikasyonu

> **Amaç:** Klasik Bomberman mekaniklerine dayanan, masaüstü ve mobilde (PWA) 60 FPS akıcılığında, düşük gecikmeli, sunucu otoriter Cloudflare Durable Objects altyapılı gerçek zamanlı çok oyunculu + offline bota karşı web oyunu.

---

## 1. Yinelemeli Eksiksizlik Denetimi ("Gerekli mi? Ekleyelim mi? Kaldıralım mı? Başka ne ekleyebiliriz?")

### Tur 1 — Çekirdek Oynanış, Harita ve Karakterler
| Soru | Karar & Gerekçe |
|---|---|
| **Gerekli mi?** 10 farklı karakter, 4 yön `walk` + `idle` + `victory/defeat` (`studio_64`, `topdown4`) | **EVET.** Her karakterin belirgin silüeti, 4 renkli imza paleti ve `64×64` net piksel sanatı (`imageSmoothingEnabled = false`) hem lobide hem arenada anlık okunabilirlik sağlar. |
| **Ekleyelim mi?** Aynı karakteri birden fazla oyuncu seçerse ne olur? | **EKLE:** Lobide aynı karakter seçimine izin verilir ama arena içinde ayak altında benzersiz oyuncu rengi halkası (P1: Altın `#F59E0B`, P2: Camgöbeği `#06B6D4`, P3: Zümrüt `#10B981`, P4: Pembe `#EC4899`) + baş üstü kullanıcı adı etiketi ile %100 ayırt edilir. |
| **Ekleyelim mi?** Bomba bırakınca oyuncunun kendi bombasının üstünde sıkışması | **EKLE:** "Pass-through on placement" kuralı: Oyuncu kendi koyduğu (veya koyduğu anda üzerinde durduğu) bombanın içinden çıkana kadar geçebilir; hitbox karo dışına çıktığı anda bomba katılaşır. |
| **Kaldıralım mı?** Gereksiz karmaşık ekipman/silah envanteri | **KALDIR:** Klasik Bomberman akıcılığını bozmamak için 5 net güçlendirme dışında ekstra silah/cephane yok. |
| **Başka ne ekleyebiliriz?** Hareket hissi ve zamanlama | **EKLE:** Köşe kaydırma (**Corner Sliding**, ~%38 karo eşiği), **Zincirleme Patlama** (visited set ile sonsuz döngüsüz anlık tetikleme), **Bomba Tekmeleme** (koridor boyunca kayma, duvar/oyuncu/alevde durma), **Sudden Death** (son 30 sn dıştan içe saat yönünde spiral kapanış + ~0.9 sn gölge uyarı telgrafı). |

### Tur 2 — Ağ Mimarisi, Bot AI ve Mobil/PWA Deneyimi
| Soru | Karar & Gerekçe |
|---|---|
| **Gerekli mi?** Sunucu otoriter 20 Hz tick + Client-Side Prediction + Interpolation | **EVET.** Cloudflare `$5` Workers planında CPU/IO tasarrufu için oda beklerken WebSocket Hibernation, maçta 20 Hz simülasyon + istemcide 60 FPS prediction/interpolation en akıcı ve ekonomik mimaridir. |
| **Ekleyelim mi?** İnternet kopması veya sekme yenileme | **EKLE:** `sessionStorage` tabanlı oturum token'ı ile **10 sn Reconnect Koruması**. Oyuncu 10 sn içinde geri dönerse aynı slottan devam eder; süre dolarsa elenir/bot devralır. |
| **Ekleyelim mi?** Online lobide boş yer kalırsa veya tek kişi test ederse | **EKLE:** Lobi sahibinin açıp kapatabileceği **"Bot ile Doldur"** anahtarı + **Tekrar Oyna** ile aynı odada yeni harita seçip maç başlatma. |
| **Kaldıralım mı?** Ağır harici ses dosyaları (MP3/OGG) | **KALDIR:** Web Audio API ile sıfır indirme boyutlu, gecikmesiz 8-bit sentetik ses motoru (bomba bırakma, fitil, patlama, zincir, güçlendirme, tekme, kalkan kırılma, 3-2-1-GO geri sayım, zafer/elenme) + HUD'da tek tık sessize alma. |
| **Başka ne ekleyebiliriz?** Elenen oyuncunun deneyimi ve mobil dokunmatik | **EKLE:** Elenen oyuncu için canlı **İzleyici Kamerası** (kalan oyuncuları yumuşak takip, tıkla/Tab ile hedef değiştirme), mobilde **dinamik sanal joystick** (dokunulan yerde belirir) + alt-orta büyük **Bomba Bırak** butonu (`navigator.vibrate(25)`). |

### Tur 3 — Görsel Efektler, Offline PWA ve Doğrulama
| Soru | Karar & Gerekçe |
|---|---|
| **Gerekli mi?** `patch-gg/pixelfx` + Offline Service Worker + Birim & Playwright Testleri | **EVET.** Tüm patlama/kıvılcım/toz/parıltı/kalkan/elenme efektleri sıfır API maliyetiyle `pixelfx`'ten üretilir; Service Worker tüm asset'leri önbelleğe alarak internetsiz Bota Karşı oynanmasını sağlar. |
| **Ekleyelim mi?** Sudden Death uyarı gölgesi & Kalkan görselleştirmesi | **EKLE:** Düşecek bloktan ~0.9 sn önce düşeceği karede yanıp sönen kırmızı hedef/gölge + Kalkan aktifken karakter etrafında dönen PixelFX enerji halkası + hasarda ~1.2 sn dokunulmazlık yanıp sönmesi. |
| **Kaldıralım mı?** Çakışan veya tutarsız PWA ikonları | **KALDIR:** Tek kaynak yüksek kaliteli `BOMB` piksel ikonundan `192×192`, `512×512` ve `maskable` ikonları üret. |
| **Başka ne ekleyebiliriz?** Skor şeffaflığı ve bot güvenliği | **EKLE:** Maç sonu skor formülü (`Eleme × 100 + Kırılan Blok × 10 + Hayatta Kalma Saniyesi × 2 + Galibiyet Bonusu 250`) ve Bot AI için **self-trap önleme** (kaçış yolu olmayan yere asla bomba bırakmama). |

---

## 2. 10 Karakter Kadrosu (`studio_64`, `topdown4`)
1. **Blaze** — Kırmızı Ateş Savaşçısı: Dikenli alev-kızılı saç, alında altın çerçeveli gözlük, alev desenli turuncu atkı, koyu kırmızı/altın zırh.
2. **Frost** — Buz Mavisi Ninja: Gümüş-buz saç, lacivert/buz mavisi ninja maskesi ve atkısı, buz kristali omuzluk, koyu çivit kıyafet.
3. **Terra** — Yeşil Orman Kaşifi: Kestane saç, yeşil kaşif başlığı/kapüşon, yaprak pelerin, kahverengi-zümrüt deri yelek ve çizmeler.
4. **Volt** — Sarı Elektrik Mühendisi: Sarı-siyah şimşek saç, teknisyen vizörü, sarı tulum/ceket, mavi enerji bobini sırt çantası.
5. **Shadow** — Mor Gölge Suikastçısı: Koyu mor kapüşon, parlayan menekşe gözler, gece-moru pelerin ve hançer kemeri.
6. **Steel** — Gri Ağır Zırhlı Robot: Çelik miğfer başlık, camgöbeği LED vizör gözler, perçinli gri-antrasit ağır plaka zırh, mekanik botlar.
7. **Coral** — Pembe/Turuncu Siber Patenci: Neon pembe-turuncu küt saç, kulaklık, turuncu-pembe siber ceket, parlak paten botları.
8. **Ember** — Turuncu Retro Pilot: Havacı şapkası ve pilot gözlüğü, krem-turuncu bomber ceket, beyaz atkı, kahverengi botlar.
9. **Jade** — Turkuaz Simyacı: Örgülü turkuaz saç, simyacı beresi, turkuaz-altın cübbe, belde iksir şişesi.
10. **Nova** — Beyaz-Altın Uzay Gezgini: Beyaz-altın astronot/kozmik başlık vizörü (yüzü/gözleri net görünür), beyaz-altın yıldız zırhı, mavi enerji çizgileri.

---

## 3. 3 Harita Teması ve Sabitler
| Harita | Boyut | Tema & Karolar | Doğuş Köşeleri |
|---|---|---|---|
| **Klasik Arena** (`classic`) | `13 × 11` | Çim/taş dama zemin, gri kesme taş kırılmaz sütun, kırmızı tuğla kırılabilir blok | `(1,1)`, `(11,1)`, `(1,9)`, `(11,9)` |
| **Orta Çağ Kalesi** (`castle`) | `19 × 15` | Yosunlu kale parke zemin, oymalı kale burcu duvar, ahşap sandık/fıçı kırılabilir blok | `(1,1)`, `(17,1)`, `(1,13)`, `(17,13)` |
| **Volkanik Laboratuvar** (`volcanic`) | `23 × 17` | Lav parıltılı ızgara zemin, obsidyen/çelik reaktör duvar, magma çatlaklı kristal blok | `(1,1)`, `(21,1)`, `(1,15)`, `(21,15)` |

- Her doğuş köşesinde başlangıçta en az 2 karelik L şeklinde boş alan garantilenir: `(x, y)`, yatay komşu ve dikey komşu asla kırılabilir/kırılmaz blokla başlamaz.
- Kırılabilir blok yoğunluğu: ~%62 (Classic), ~%65 (Castle), ~%68 (Volcanic).
- Güçlendirme düşme oranı (kırılan blok başına ~%32):
  - Ekstra Bomba (`bomb_up`): %28
  - Alev Menzili (`fire_up`): %28
  - Hız Pateni (`speed_up`): %22
  - Bomba Tekmeleme (`kick`): %14
  - Kalkan (`shield`): %8 (nadir)

---

## 4. Protokol, Durum Yönetimi ve Cloudflare Altyapısı
- **Monorepo:** `packages/shared`, `apps/web`, `apps/worker`.
- **Simülasyon:** `TICK_RATE = 60` Hz (yerel motor ve sunucu fizik adımı), ağ yayını `SNAPSHOT_RATE = 20` Hz (her 3 simülasyon adımında 1 snapshot).
- **`LobbyRegistry` Durable Object:** SQLite tablosu (`rooms`) ile açık/bekleyen odaları tutar; `/ws/lobby` WebSocket Hibernation istemcilerine anlık oda listesi gönderir; `alarm()` her 60 saniyede bir süresi dolmuş/boş odaları temizler.
- **`GameRoom` Durable Object:** Oda ID'sine göre `idFromName(roomId)` / `getByName(roomId)` ile tekil örnek. Bekleme fazında WebSocket Hibernation aktif; oyun başladığında 20 Hz döngü (`setInterval` / alarm + `blockConcurrencyWhile` sadece ilk kurulumda). 10 sn reconnect grace period.
- **Deploy:** `apps/worker/wrangler.jsonc` içinde `assets` (`../web/dist`), `durable_objects`, `migrations` (`new_sqlite_classes: ["LobbyRegistry", "GameRoom"]`), `observability: { enabled: true, traces: { enabled: true } }` ve `bomb.ferhatgunes.com.tr` custom domain.
