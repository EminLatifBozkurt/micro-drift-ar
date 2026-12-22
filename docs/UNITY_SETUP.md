# Unity Kurulum ve Entegrasyon Rehberi (Micro-Drift AR)

Bu rehber, oluşturduğumuz C# script'lerini sıfırdan bir Unity projesinde 10 dakikada çalışır hale getirmen için adım adım hazırlanmıştır.

## 1. Unity Projesi Oluşturma
1. **Unity Hub**'ı aç ve **Unity 6** (veya **2022.3 LTS**) ile yeni bir **3D (URP - Universal Render Pipeline)** projesi oluştur.
2. Proje açıldığında bu klasördeki `Assets/_Project/` klasörünü doğrudan Unity projenin `Assets/` klasörünün içine kopyala (veya projeyi doğrudan bu klasörde aç).

## 2. Gerekli Paketleri Kur (Package Manager)
`Window > Package Manager` (Unity Registry) üzerinden şu paketleri kur:
1. **AR Foundation** (`com.unity.xr.arfoundation`)
2. **Google ARCore XR Plugin** (Android için) ve/veya **Apple ARKit XR Plugin** (iOS için)
3. **Netcode for GameObjects** (`com.unity.netcode.gameobjects`)
4. **Relay** (`com.unity.services.relay`) — *Authentication paketi otomatik gelir.*
5. **Input System** (opsiyonel, mevcut script'ler hem standart Input hem mobil UI butonlarıyla uyumludur).

## 3. XR Plug-in Management Ayarı
1. `Edit > Project Settings > XR Plug-in Management` bölümüne git.
2. Android sekmesinde **Google ARCore**, iOS sekmesinde **Apple ARKit** kutucuğunu işaretle.
3. `Project Settings > Services` kısmından ücretsiz Unity Gaming Services projeni bağla ve **Relay** servisini aktif et.

## 4. Sahne Kurulumu (`ARRaceArena.unity`)
1. Sahnedeki varsayılan `Main Camera`'yı sil.
2. Sağ tık > `XR > AR Session` ve `XR > XR Origin (Mobile AR)` ekle.
3. `XR Origin` objesine **AR Tracked Image Manager** bileşenini ekle:
   - Bir `Reference Image Library` oluştur ve masaya koyacağın referans görselini (fiziksel boyutunu örn. `0.15` metre = 15 cm olarak) tanımla.
   - `SharedSpaceAnchor.cs` script'ini `XR Origin` objesine ekle.
4. Sahneye boş bir obje oluştur: `NetworkManager`:
   - `NetworkManager` (Unity Transport seçili) ve `LobbyRelayManager.cs` bileşenlerini ekle.
5. Sahneye boş bir obje oluştur: `RaceManager`:
   - `NetworkObject` ve `RaceManager.cs` bileşenlerini ekle.

## 5. Prefab Kurulumu
* **PlayerCar Prefab:**
  - Meshy AI'dan indirdiğin RC araba modelini sahneye al (ölçeği masaüstü için `0.05`–`0.08` civarı yap).
  - Üzerine `Rigidbody`, `BoxCollider`, `NetworkObject`, `NetworkTransform`, `MicroCarController.cs` ve `WeaponSystem.cs` ekle.
  - Prefab yapıp `NetworkManager > Player Prefab` alanına sürükle.
* **Rocket Prefab:**
  - Roket modeline `Rigidbody` (Use Gravity: kapalı), `SphereCollider` (Is Trigger: açık), `NetworkObject`, `NetworkTransform` ve `RocketProjectile.cs` ekle.
  - Prefab yapıp `NetworkManager > Network Prefabs List` listesine ekle ve `WeaponSystem.cs` içindeki `rocketPrefab` alanına bağla.
* **Checkpoint Prefab:**
  - Kapı modeline `BoxCollider` (Is Trigger: açık) ve `CheckpointGate.cs` ekle.

## 6. Telefona Derleme (Build)
* **Android:** `File > Build Settings > Android > Switch Platform`. `Player Settings > Other Settings` içinde Minimum API Level en az **Android 7.0 (API 24)**, Scripting Backend **IL2CPP**, Target Architectures **ARM64** olsun.
* **iOS:** `iOS` seçip Xcode projesi olarak build al ve iPhone'a yükle.
