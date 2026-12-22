# Micro-Drift AR — Oyun Tasarım Dokümanı (GDD) ve AI Üretim Ağı

## 1. Oyun Özeti
* **Oyun Adı:** Micro-Drift AR (Çalışma Adı)
* **Tür:** Çok Oyunculu AR Masaüstü / Oda İçi Yarış & Savaş (Arcade Combat Racing)
* **Platform:** iOS (ARKit) & Android (ARCore) — Unity + AR Foundation
* **Oyuncu Sayısı:** 2–4 Oyuncu (Aynı odada ortak AR alanı)
* **Viral Hook:** "Kendi dağınık masanı/odanı saniyeler içinde arkadaşlarınla roketli yarış pistine çevir." Gerçek bardak, kitap ve eşyalar doğal engel olur; masanın ortasına konulan tek bir referans kartı ile iki telefon milimetrik aynı 3D uzayda yarışır.

---

## 2. Çekirdek Oyun Döngüsü (Core Loop)
1. **Oda Kur / Katıl (5 sn):** Host oyuncu "Oda Kur" der ve 6 haneli Unity Relay kodu alır. Arkadaşı kodu girip bağlanır.
2. **Ortak Alan Eşleştirme (5 sn):** Masanın ortasına 1 adet referans görseli (QR veya oyun logosu) konur. İki telefon da kamerayı bu görsele tuttuğu anda oyun dünyasının `(0, 0, 0)` merkezi kilitlenir.
3. **Pist Kurulumu (10 sn):** Host oyuncu masanın üzerine 3–4 adet AR Checkpoint kapısı ve silah kutusu yerleştirir (veya hazır oval/sekiz pist şablonunu tek tıkla bırakır).
4. **Yarış & Savaş (2-3 dk):**
   - **Sürüş:** Arcade drift fiziği, keskin dönüşlerde turbo biriktirme.
   - **Silahlar:** Güdümlü Roket (hedefi yavaşlatır/savurur), Zemin Mayını (arkaya bırakılır), Turbo Kalkanı.
5. **Bitiş & Tekrar:** 3 turu ilk bitiren kazanır, skor tablosu ve "Hemen Tekrar Oyna" ekranı gelir.

---

## 3. 5 Katmanlı Yapay Zeka & Uygulama Üretim Ağı

| Katman | Araç / Yapay Zeka | Bu Oyunda Ne Üretecek? | Nereye Atılacak? |
| :--- | :--- | :--- | :--- |
| **1. Mimari & Beyin** | Antigravity + Gemini | GDD, klasör yapısı, C# script'leri, hata ayıklama | `docs/` ve `Assets/_Project/Scripts/` |
| **2. 3D & 2D Asset** | Meshy AI / Tripo3D + Flux | RC araba, roket, checkpoint kapısı, UI butonları | `Assets/_Project/Models/` ve `UI/` |
| **3. Ses & Müzik** | ElevenLabs SFX + Suno | Motor, drift, roket, patlama sesleri + synthwave müzik | `Assets/_Project/Audio/` |
| **4. Motor & AR Kod** | Unity 6 / 2022.3 + AR Foundation + NGO | AR takip, fizik, multiplayer senkronizasyon | `Assets/_Project/Scenes/` |
| **5. Test & Viral** | Xcode / Android Build + CapCut | Gerçek masada oynanış çekimi, 15-30 sn Reels/TikTok | TikTok, Reels, Shorts |

---

## 4. Hazır AI Asset Promptları (Kopyala-Yapıştır)

### 3D Modeller (Meshy AI / Tripo3D — `.glb` veya `.fbx` olarak indir)
* **RC Araba:**
  > `Stylized low-poly cyberpunk RC drift car, neon cyan and magenta glowing rims, compact tabletop toy scale, clean topology, game-ready asset, no background`
* **Roket Mermisi:**
  > `Stylized cartoon plasma rocket missile, glowing orange thruster, low-poly game asset, clean geometry`
* **Checkpoint Kapısı:**
  > `Futuristic holographic racing checkpoint gate arch, glowing neon blue energy frame, low-poly sci-fi game asset`
* **Silah Kutusu (Item Box):**
  > `Floating sci-fi holographic powerup cube with glowing question mark icon, neon yellow and purple, low-poly game asset`

### 2D Arayüz / UI (Flux / Midjourney — `.png` olarak indir)
* **Referans Kartı (Masaya konulacak görsel):**
  > `High-contrast geometric cyberpunk racing emblem, stark black and white pattern with neon cyan accents, square badge, crisp vector lines, ideal for AR image tracking`
* **UI İkonları:**
  > `Flat vector mobile game UI icons set: rocket icon, nitro flame icon, shield icon, steering wheel, glowing neon style on dark background`

### Ses Efektleri (ElevenLabs Sound Effects — `.wav` olarak indir)
* **Motor / Drift:** `Small electric RC car motor accelerating and tire screeching drift on wooden table, arcade game sfx`
* **Roket Atışı:** `Futuristic arcade plasma rocket launch whoosh, punchy game sound effect`
* **Patlama / Vuruş:** `Punchy cartoon sci-fi explosion hit, arcade racing game sfx`
* **Tur / Checkpoint:** `Crisp futuristic sci-fi chime checkpoint pass, ascending synth tone`

### Müzik (Suno / Udio — `.mp3` olarak indir)
* **Yarış Müziği:**
  > `Upbeat energetic arcade cyberpunk synthwave racing music, fast tempo 135 BPM, catchy bassline, instrumental only, loopable video game soundtrack`

---

## 5. Proje Klasör Yapısı
```text
Assets/
└── _Project/
    ├── Audio/           # ElevenLabs SFX (.wav) & Suno müzik (.mp3)
    ├── Materials/       # Neon/URP materyalleri
    ├── Models/          # Meshy AI'dan gelen .glb/.fbx modeller
    ├── Prefabs/         # Networked RC Car, Rocket, Checkpoint prefabları
    ├── Scenes/          # MainMenu.unity, ARRaceArena.unity
    ├── Scripts/
    │   ├── AR/          # SharedSpaceAnchor.cs (Ortak AR merkezi)
    │   ├── Combat/      # WeaponSystem.cs, RocketProjectile.cs
    │   ├── Game/        # RaceManager.cs, CheckpointGate.cs
    │   ├── Network/     # LobbyRelayManager.cs (Unity Relay + NGO)
    │   └── Vehicle/     # MicroCarController.cs (Drift & Kontrol)
    └── UI/              # HUD, dokunmatik kontroller, lobi ekranı
```
