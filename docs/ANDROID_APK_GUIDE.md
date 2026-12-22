# Android APK Oluşturma Rehberi (Capacitor — Unity Yok!)

Bu proje **Capacitor** ile doğrudan gerçek bir **Android mobil uygulamasına (`.apk`)** dönüşecek şekilde yapılandırıldı.

## 1. Gereksinimler
* Node.js (bilgisayarında kurulu)
* [Android Studio](https://developer.android.com/studio) (sadece `.apk` derlemek için)

## 2. 3 Komutta Android Projesini Oluştur
`web` klasörünün içinde terminal aç ve sırayla çalıştır:

```powershell
cd web
npm install
npx cap add android
npx cap sync android
npx cap open android
```

## 3. APK Al ve Telefona Kur
1. Android Studio açıldığında üst menüden **`Build > Build Bundle(s) / APK(s) > Build APK(s)`** seçeneğine tıkla.
2. Oluşan `app-debug.apk` dosyasını telefonuna atıp kur — gerçek mobil oyun gibi ikonuyla tam ekran açılır!

> **Çok Oyunculu Sunucu Notu:** Arkadaşlarınla dışarıda (farklı Wi-Fi / 4G'de) oynamak için `web/server.js` dosyasını ücretsiz **Render.com** veya **Railway**'e atıp `game.js` içindeki WebSocket adresine o sunucu linkini yazman yeterli.
