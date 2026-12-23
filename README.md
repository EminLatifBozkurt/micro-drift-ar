# Micro-Drift AR — Çok Oyunculu Mobil AR Yarış & Roket Savaşı

Gerçek zamanlı çok oyunculu, **Light Wars AR** tarzı Sci-Fi HUD'a sahip, 3 farklı 3D araç sınıfı (**Cyber Drift, Monster Buggy, Hyper F1**) ve 2 farklı pisti (**Neon Pist, Çapraz 8**) olan mobil AR yarış oyunu.

## Özellikler
* **Modüler Mimari:** `web/public/js/` (`config`, `audio`, `models`, `network`, `ui`, `main`).
* **Canlı 3D Garaj Vitrini:** Araç tipi, gövde/jant/roket rengi özelleştirme + XP kaydı.
* **Güvenlik Zırhlı Çok Oyunculu Sunucu:** Rate limit, paket boyutu limiti, hile/koordinat doğrulama, hayalet oyuncu temizliği ve canlı `PING (ms)` ölçümü.
* **Çevrimdışı Destek:** Service Worker (`sw.js`) ile anında açılış ve internetsiz **Solo + AI Bot** modu.
* **Android APK & Bulut Sunucu:** Sıfır Unity kurulumuyla GitHub Actions üzerinden otomatik `.apk` derleme + Render.com 1 tıkla HTTPS/WSS sunucu.

## Hızlı Başlangıç (Yerel Test)
```powershell
node web/server.js
```
Tarayıcıdan `http://localhost:3000` adresini aç.

## İnternete Çıkış (Ücretsiz HTTPS/WSS Sunucu)
1. Bu projeyi GitHub'a yükle.
2. [Render.com](https://render.com) üzerinde **New > Blueprint** diyerek bu repoyu seç (`render.yaml` otomatik algılanır).
3. Verilen `https://...onrender.com` adresini arkadaşlarınla paylaş veya APK içindeki **Sunucu Adresi** kutusuna yaz.

## Android `.apk` İndirme
GitHub'a push ettiğinde **Actions > Build Micro-Drift AR APK** otomatik çalışır ve 2 dakikada indirilebilir `app-debug.apk` üretir.
