// Micro-Drift AR — Mobil 6DoF AR yarış oyunu, ana orkestratör
import { CAR_CLASSES, TOTAL_LAPS, loadProfile, saveProfile } from './config.js';
import { AudioManager } from './audio.js';
import { createCarMesh, createCockpitRig, buildTrack } from './models.js';
import { NetworkClient } from './network.js';
import { UIManager } from './ui.js';
import { ARWorldManager } from './ar-xr.js';
import { scanCameraAndGenerateTrack } from './scanner.js';

const audio = new AudioManager();
const ui = new UIManager();
const profile = loadProfile();

// --- Jiroskop & Masaüstü AR Perspektif Kilidi ---
// Masayı taradığın andaki telefon eğimini (beta/gamma) ve yönünü (alpha) yakalar,
// telefonu hareket ettirdikçe 3D kamerayı masanın perspektifine göre gerçek zamanlı senkronize eder.
const gyro = { active: false, alpha: 0, beta: 45, gamma: 0, baseAlpha: 0, baseBeta: 45 };

function initGyroscope() {
  const onOrient = (e) => {
    if (e.alpha === null || e.beta === null) return;
    gyro.active = true;
    gyro.alpha = e.alpha;
    gyro.beta = e.beta;
    gyro.gamma = e.gamma || 0;
  };
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission().then((res) => {
      if (res === 'granted') window.addEventListener('deviceorientation', onOrient);
    }).catch(() => {});
  } else {
    window.addEventListener('deviceorientation', onOrient);
  }
}

function lockTablePerspective() {
  gyro.baseAlpha = gyro.alpha;
  gyro.baseBeta = gyro.beta;
}

// --- Arka Kamerayı Otomatik Başlat (Gerçek Dünya Arka Planı) ---
const videoEl = document.getElementById('ar-camera');
const scanOverlay = document.getElementById('scan-overlay');
let cameraStarted = false;

async function startLiveRearCamera() {
  if (cameraStarted) return true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    videoEl.srcObject = stream;
    await videoEl.play().catch(() => {});
    cameraStarted = true;
    document.body.style.background = 'transparent';
    return true;
  } catch {
    return false;
  }
}
// Açılır açılmaz arka kamerayı açmayı dene
startLiveRearCamera();

// Kare hızından bağımsız sönümleme: 60fps'teki "kare başı kalan oran"ı dt'ye çevirir
const damp = (perFrame60, dt) => Math.pow(perFrame60, dt * 60);
const smooth = (perFrame60, dt) => 1 - Math.pow(perFrame60, dt * 60);

// ---------------------------------------------------------------------------
// Render & sahne
// ---------------------------------------------------------------------------
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.05, 140);
scene.add(camera); // Kokpit kameraya bağlı olacağı için kamerayı sahneye ekliyoruz
scene.add(new THREE.HemisphereLight(0xaad8ff, 0x161b33, 0.95));
const keyLight = new THREE.DirectionalLight(0x00f5ff, 1.5);
keyLight.position.set(10, 22, 12);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0xff2a85, 0.85);
rimLight.position.set(-10, 12, -10);
scene.add(rimLight);

// Pist, araçlar, roketler, engeller: hepsi bu köke bağlı → AR'da birlikte gerçek dünyaya kilitlenir
const arenaRoot = new THREE.Group();
scene.add(arenaRoot);

// Paylaşılan geometri/materyaller (mobilde her efekt için yeni nesne üretip GC'yi boğmamak için)
const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
const particleMats = new Map();
const particleMat = (hex) => {
  if (!particleMats.has(hex)) particleMats.set(hex, new THREE.MeshBasicMaterial({ color: hex }));
  return particleMats.get(hex);
};
const rocketGeo = new THREE.SphereGeometry(0.22, 12, 12);
const rocketMats = new Map();
const rocketMat = (hex) => {
  if (!rocketMats.has(hex)) rocketMats.set(hex, new THREE.MeshBasicMaterial({ color: hex }));
  return rocketMats.get(hex);
};
const obstacleGeo = new THREE.BoxGeometry(0.85, 0.75, 0.85);
const obstacleMat = new THREE.MeshStandardMaterial({ color: 0xa05aff, emissive: 0x6a00ff, emissiveIntensity: 0.55 });

// ---------------------------------------------------------------------------
// Oyun durumu
// ---------------------------------------------------------------------------
let track = buildTrack(arenaRoot, profile.trackType);
let showcaseCar = null;
let myCarMesh = null;
let cockpitRig = null;
let botCar = null;
let myId = 'SOLO';
let mySlot = 0;
let isPlaying = false;
let raceCanMove = false;
let raceStartTime = 0;
// 0: DIŞTAN (Masaüstü AR Perspektif - Varsayılan!), 1: İÇTEN (Kokpit 1. Şahıs), 2: TAKİP (Arkadan)
let camMode = 0;
let camShake = 0;
let wheelAngle = 0;
let countdownTimers = [];
let wakeLock = null;

const remoteCars = new Map();
const rockets = [];
const obstacles = [];
const particles = [];

const carState = {
  x: 0, y: 0, z: 0, rot: 0, vx: 0, vy: 0, vz: 0,
  ammo: 3, lap: 1, nextCp: 1, progress: 0, rank: 1,
  nitro: 60, driftScore: 0, driftCharge: 0, wasDrifting: false,
  roll: 0, pitch: 0, stunTimer: 0, lastFire: 0, lastObs: 0, offTrack: false
};
const input = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };

// ---------------------------------------------------------------------------
// AR
// ---------------------------------------------------------------------------
const arWorld = new ARWorldManager(renderer, scene, arenaRoot, {
  onStatus: (msg) => ui.showTagCard('📡 AR', msg, 2600),
  onStart: () => { cancelCountdown(); raceCanMove = false; },
  onPlaced: () => {
    ui.showTagCard('🔒 PARKUR KİLİTLENDİ', 'Etrafında yürüyebilirsin, parkur yerinde kalır', 1800);
    if (isPlaying) resetRace();
  },
  onUnplaced: () => { cancelCountdown(); raceCanMove = false; },
  onEnd: () => { if (isPlaying) resetRace(); }
});

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------
function syncGarageUI() {
  const mark = (selector, attr, value) => {
    document.querySelectorAll(selector).forEach((b) => b.classList.toggle('active', b.dataset[attr] === value));
  };
  mark('#car-tabs .tab-btn', 'car', profile.carType);
  mark('#track-tabs .tab-btn', 'track', profile.trackType);
  mark('#body-swatches .swatch', 'color', profile.bodyColor);
  mark('#rim-swatches .swatch', 'color', profile.rimColor);
  mark('#rocket-swatches .swatch', 'color', profile.rocketColor);
  ui.el.inputName.value = profile.name;
  ui.el.inputServer.value = profile.serverUrl;
  ui.updateXp(profile.xp);
}

function rebuildShowcase() {
  if (showcaseCar) { arenaRoot.remove(showcaseCar); showcaseCar = null; }
  if (!isPlaying) {
    showcaseCar = createCarMesh(arenaRoot, profile.bodyColor, profile.rimColor, profile.carType);
    showcaseCar.position.set(0, 0.2, 0);
    showcaseCar.scale.setScalar(1.6);
  }
}

function switchTrack(type, customData = null) {
  profile.trackType = type;
  arenaRoot.remove(track.trackGroup);
  track = buildTrack(arenaRoot, type, customData);
}

function addXp(amount) {
  profile.xp += amount;
  saveProfile(profile);
  ui.updateXp(profile.xp);
}

// Grid başlangıç pozisyonu: start çizgisinin hemen önü, 2 şerit, sıra sıra
function startPose(slot) {
  const t = 0.012;
  const p = track.trackCurve.getPointAt(t);
  const tan = track.trackCurve.getTangentAt(t);
  const nx = -tan.z;
  const nz = tan.x;
  const lateral = slot % 2 === 0 ? -0.8 : 0.8;
  const back = Math.floor(slot / 2) * 1.8;
  return {
    x: p.x + nx * lateral - tan.x * back,
    z: p.z + nz * lateral - tan.z * back,
    rot: Math.atan2(tan.x, tan.z)
  };
}

function nearestOnTrack(x, z) {
  const pts = track.trackPoints;
  const n = pts.length - 1;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = pts[i].x - x;
    const dz = pts[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  const dist = Math.sqrt(bestD);
  const onRoad = dist <= track.roadWidth / 2 + 0.45;
  return { frac: best / n, dist, groundY: onRoad ? pts[best].y : 0 };
}

function spawnParticles(x, y, z, colorHex, count = 6, speed = 3.5) {
  const mat = particleMat(colorHex);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.set(x, y, z);
    arenaRoot.add(m);
    particles.push({
      mesh: m,
      vx: (Math.random() - 0.5) * speed,
      vy: Math.random() * speed * 0.8,
      vz: (Math.random() - 0.5) * speed,
      life: 0.35 + Math.random() * 0.25
    });
  }
}

function spawnRocket(x, z, rot, ownerId, colorHex = '#ff5500') {
  const mesh = new THREE.Mesh(rocketGeo, rocketMat(colorHex));
  mesh.position.set(x, 0.35, z);
  arenaRoot.add(mesh);
  rockets.push({ mesh, x, z, rot, ownerId, life: 2.2 });
  audio.playTone(540, 0.18, 'sawtooth', 0.09);
}

function spawnObstacle(x, z) {
  const mesh = new THREE.Mesh(obstacleGeo, obstacleMat);
  mesh.position.set(x, 0.38, z);
  arenaRoot.add(mesh);
  obstacles.push({ mesh, x, z, life: 20 });
  audio.playTone(300, 0.12, 'triangle', 0.08);
}

function clearArenaObjects() {
  for (const list of [rockets, obstacles, particles]) {
    list.forEach((o) => arenaRoot.remove(o.mesh));
    list.length = 0;
  }
}

function clearRemoteCars() {
  for (const rc of remoteCars.values()) arenaRoot.remove(rc.mesh);
  remoteCars.clear();
}

function applyHit(byName) {
  const stats = CAR_CLASSES[profile.carType] || CAR_CLASSES.drift;
  carState.stunTimer = 1.1 * stats.stunMult;
  camShake = 0.6;
  ui.vibrate([80, 40, 80]);
  audio.playTone(140, 0.35, 'square', 0.12);
  spawnParticles(carState.x, 0.4, carState.z, 0xff2a85, 14, 6);
  ui.showTagCard('💥 VURULDUN!', `${byName} seni roketle vurdu!`, 1400);
}

// ---------------------------------------------------------------------------
// Ağ
// ---------------------------------------------------------------------------
const net = new NetworkClient({
  onError: (msg) => ui.showError(msg),
  onPing: (ms) => { ui.el.ping.textContent = `${ms}ms`; },
  onMessage: (msg) => {
    if (msg.type === 'error') {
      ui.showError(msg.message);
      net.disconnect();
    } else if (msg.type === 'joined') {
      myId = msg.clientId;
      mySlot = msg.spawnIndex || 0;
      msg.players.forEach((p) => addRemotePlayer(p));
      openScanFlow(msg.roomCode, false);
    } else if (msg.type === 'player_joined') {
      addRemotePlayer(msg);
      ui.showTagCard('⚡ YENİ RAKİP', `${msg.id} odaya katıldı`, 1400);
    } else if (msg.type === 'player_left') {
      const rc = remoteCars.get(msg.id);
      if (rc) { arenaRoot.remove(rc.mesh); remoteCars.delete(msg.id); }
    } else if (msg.type === 'state') {
      const rc = remoteCars.get(msg.id);
      if (rc) {
        rc.targetX = msg.x; rc.targetY = msg.y || 0; rc.targetZ = msg.z; rc.targetRot = msg.rot;
        rc.progress = msg.p || 0;
      }
    } else if (msg.type === 'rocket') {
      spawnRocket(msg.x, msg.z, msg.rot, msg.id, msg.color || '#ff5500');
    } else if (msg.type === 'obstacle') {
      spawnObstacle(msg.x, msg.z);
    } else if (msg.type === 'hit' && msg.targetId === myId) {
      applyHit(msg.id);
    } else if (msg.type === 'win' && isPlaying) {
      finishMatch(`🏁 ${msg.id} KAZANDI`, 60);
    }
  }
});

function addRemotePlayer(p) {
  if (remoteCars.has(p.id)) return;
  const mesh = createCarMesh(arenaRoot, p.bodyColor || p.color || '#ff2a85', p.rimColor || '#ffffff', p.carType || 'drift');
  const pose = startPose(p.spawnIndex || 0);
  mesh.position.set(pose.x, 0, pose.z);
  mesh.rotation.y = pose.rot;
  remoteCars.set(p.id, { mesh, targetX: pose.x, targetY: 0, targetZ: pose.z, targetRot: pose.rot, progress: 0 });
}

// ---------------------------------------------------------------------------
// Yarış akışı
// ---------------------------------------------------------------------------
function cancelCountdown() {
  countdownTimers.forEach(clearTimeout);
  countdownTimers = [];
  ui.el.countdown.classList.add('hidden');
}

function startCountdown() {
  cancelCountdown();
  raceCanMove = false;
  ui.el.countdown.classList.remove('hidden');
  const steps = ['3', '2', '1', 'BAŞLA!'];
  steps.forEach((label, i) => {
    countdownTimers.push(setTimeout(() => {
      ui.el.countdown.textContent = label;
      const last = i === steps.length - 1;
      audio.playTone(last ? 880 : 440, last ? 0.25 : 0.14, 'sine', 0.1);
      if (last) {
        raceCanMove = true;
        raceStartTime = performance.now();
        countdownTimers.push(setTimeout(() => ui.el.countdown.classList.add('hidden'), 650));
      }
    }, i * 750));
  });
}

function resetRace() {
  clearArenaObjects();
  const pose = startPose(mySlot);
  Object.assign(carState, {
    x: pose.x, y: 0, z: pose.z, rot: pose.rot, vx: 0, vy: 0, vz: 0,
    ammo: 3, lap: 1, nextCp: 1, progress: 0, rank: 1,
    nitro: 60, driftScore: 0, driftCharge: 0, wasDrifting: false,
    roll: 0, pitch: 0, stunTimer: 0, offTrack: false
  });
  if (botCar) {
    botCar.dist = 0.012 * track.length;
    botCar.stunTimer = 0;
    botCar.fireCooldown = 4;
  }
  track.powerups.forEach((pu) => { pu.cooldown = 0; pu.mesh.visible = true; });

  ui.el.lap.textContent = `1/${TOTAL_LAPS}`;
  ui.el.ammo.textContent = '3';
  ui.el.driftScore.textContent = '0';
  ui.el.timer.textContent = '00:00.0';
  ui.el.finish.classList.add('hidden');
  isPlaying = true;
  audio.ensureEngine();

  // AR açıkken parkur yerleştirilmeden yarış başlamaz
  if (arWorld.active && !arWorld.isPlaced) {
    cancelCountdown();
    raceCanMove = false;
    return;
  }
  startCountdown();
}

function startGame(roomLabel, withBot) {
  if (showcaseCar) { arenaRoot.remove(showcaseCar); showcaseCar = null; }
  if (myCarMesh) arenaRoot.remove(myCarMesh);
  if (cockpitRig) { camera.remove(cockpitRig.group); cockpitRig = null; }
  if (botCar) arenaRoot.remove(botCar.mesh);
  botCar = null;

  ui.showHud(roomLabel);
  ui.el.ping.textContent = withBot ? '--' : '...';
  myCarMesh = createCarMesh(arenaRoot, profile.bodyColor, profile.rimColor, profile.carType);
  cockpitRig = createCockpitRig(profile.bodyColor);
  camera.add(cockpitRig.group);
  if (withBot) {
    botCar = { mesh: createCarMesh(arenaRoot, '#ff2a85', '#ffe600', 'f1'), dist: 0, lane: 0.8, stunTimer: 0, fireCooldown: 4 };
  }
  resetRace();
}

function finishMatch(title, xpReward) {
  isPlaying = false;
  raceCanMove = false;
  cancelCountdown();
  audio.updateEngine(0, false);
  const totalXp = xpReward + Math.round(carState.driftScore * 0.1);
  addXp(totalXp);
  ui.showFinish(title, totalXp);
  ui.vibrate([60, 40, 100]);
}

function backToLobby() {
  if (arWorld.active) arWorld.toggle(document.body);
  scanOverlay.classList.add('hidden');
  arenaRoot.visible = true;
  isPlaying = false;
  raceCanMove = false;
  cancelCountdown();
  clearArenaObjects();
  clearRemoteCars();
  if (myCarMesh) { arenaRoot.remove(myCarMesh); myCarMesh = null; }
  if (cockpitRig) { camera.remove(cockpitRig.group); cockpitRig = null; }
  if (botCar) { arenaRoot.remove(botCar.mesh); botCar = null; }
  net.disconnect();
  audio.updateEngine(0, false);
  ui.showLobby();
  rebuildShowcase();
}

function fireRocket() {
  const now = performance.now() / 1000;
  if (!isPlaying || !raceCanMove || carState.ammo <= 0 || now - carState.lastFire < 0.7) return;
  carState.lastFire = now;
  carState.ammo--;
  ui.el.ammo.textContent = carState.ammo;
  ui.vibrate(30);
  const sx = carState.x + Math.sin(carState.rot) * 1.1;
  const sz = carState.z + Math.cos(carState.rot) * 1.1;
  spawnRocket(sx, sz, carState.rot, myId, profile.rocketColor);
  net.send({ type: 'rocket', x: sx, z: sz, rot: carState.rot, color: profile.rocketColor });
}

function dropObstacle() {
  const now = performance.now() / 1000;
  if (!isPlaying || !raceCanMove || now - carState.lastObs < 2.0) return;
  carState.lastObs = now;
  ui.vibrate(25);
  const ox = carState.x - Math.sin(carState.rot) * 1.4;
  const oz = carState.z - Math.cos(carState.rot) * 1.4;
  spawnObstacle(ox, oz);
  net.send({ type: 'obstacle', x: ox, z: oz });
}

// Ekran açık kalsın + tam ekran + yatay kilit (kullanıcı dokunuşu içinde çağrılmalı)
async function enterMobileGameMode() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch { /* desteklenmiyorsa sorun değil */ }
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch { /* yok say */ }
}

// ---------------------------------------------------------------------------
// Lobi & garaj
// ---------------------------------------------------------------------------
function bindSwatches(id, key) {
  const el = document.getElementById(id);
  el.querySelectorAll('.swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      profile[key] = btn.dataset.color;
      saveProfile(profile);
      syncGarageUI();
      audio.playTone(620, 0.08, 'sine', 0.06);
      rebuildShowcase();
    });
  });
}
bindSwatches('body-swatches', 'bodyColor');
bindSwatches('rim-swatches', 'rimColor');
bindSwatches('rocket-swatches', 'rocketColor');

document.querySelectorAll('#car-tabs .tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    profile.carType = btn.dataset.car;
    saveProfile(profile);
    syncGarageUI();
    audio.playTone(700, 0.08, 'sine', 0.06);
    rebuildShowcase();
  });
});

document.querySelectorAll('#track-tabs .tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTrack(btn.dataset.track);
    syncGarageUI();
    audio.playTone(580, 0.08, 'sine', 0.06);
  });
});

let pendingRoom = null;

function openScanFlow(roomLabel, withBot) {
  pendingRoom = { roomLabel, withBot };
  ui.el.lobby.classList.add('hidden');
  ui.el.hud.classList.add('hidden');
  ui.el.finish.classList.add('hidden');
  if (showcaseCar) { arenaRoot.remove(showcaseCar); showcaseCar = null; }
  arenaRoot.visible = false;
  scanOverlay.classList.remove('hidden');
  startLiveRearCamera();
}

function confirmScanAndStart() {
  scanOverlay.classList.add('hidden');
  initGyroscope();
  lockTablePerspective();
  const scanned = scanCameraAndGenerateTrack(videoEl);
  switchTrack('scanned', scanned);
  arenaRoot.visible = true;
  audio.playTone(840, 0.16, 'sine', 0.1);
  ui.vibrate(35);

  const info = pendingRoom || { roomLabel: 'SOLO + BOT', withBot: true };
  startGame(info.roomLabel, info.withBot);
  const modeTitle = scanned.sceneMode === 'room' ? '🏠 KOMPLE ODA — 2 KATLI PİST!' : '🪑 MASAÜSTÜ PİSTİ!';
  ui.showTagCard(
    modeTitle,
    `${scanned.worldObstacles.length} cisim algılandı! Rampalardan üst kata çık!`,
    2800
  );
}

function launchMode(mode) {
  ui.showError('');
  profile.name = (ui.el.inputName.value || 'PILOT').trim().toUpperCase().slice(0, 12);
  profile.serverUrl = ui.el.inputServer.value.trim();
  saveProfile(profile);
  enterMobileGameMode();
  startLiveRearCamera();
  if (mode === 'solo') {
    myId = 'SOLO';
    mySlot = 0;
    openScanFlow('SOLO + BOT', true);
  } else {
    net.connect(mode, ui.el.inputCode.value, profile.serverUrl, profile);
  }
}

document.getElementById('btn-scan-capture').onclick = confirmScanAndStart;
document.getElementById('btn-rescan').onclick = () => {
  if (!isPlaying) return;
  cancelCountdown();
  raceCanMove = false;
  openScanFlow(ui.el.room.textContent, !!botCar);
};

document.getElementById('btn-create').onclick = () => launchMode('create');
document.getElementById('btn-join').onclick = () => launchMode('join');
document.getElementById('btn-solo').onclick = () => launchMode('solo');
document.getElementById('btn-rematch').onclick = resetRace;
document.getElementById('btn-back-lobby').onclick = backToLobby;

const CAM_LABELS = ['🛸 DIŞTAN (MASAÜSTÜ AR)', '🏎️ İÇTEN (KOKPİT)', '🎥 TAKİP (ARKADAN)'];
document.getElementById('btn-cam-toggle').onclick = () => {
  camMode = (camMode + 1) % 3;
  ui.showTagCard(CAM_LABELS[camMode], 'Kamera açısı değişti', 1100);
};
document.getElementById('btn-ar-toggle').onclick = () => arWorld.toggle(document.body);
document.getElementById('btn-replace').onclick = () => arWorld.resetPlacement();
document.getElementById('btn-mute').onclick = (e) => {
  e.currentTarget.textContent = audio.toggleMute() ? '🔇' : '🔊';
};

// ---------------------------------------------------------------------------
// Dokunmatik kontroller (çoklu dokunuş, takılı kalma yok)
// ---------------------------------------------------------------------------
function bindHold(id, key) {
  const el = document.getElementById(id);
  const press = (e) => {
    e.preventDefault();
    if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
    input[key] = true;
    el.classList.add('pressed');
  };
  const release = () => {
    input[key] = false;
    el.classList.remove('pressed');
  };
  el.addEventListener('pointerdown', press);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => el.addEventListener(ev, release));
}
bindHold('btn-left', 'left');
bindHold('btn-right', 'right');
bindHold('btn-gas', 'gas');
bindHold('btn-drift', 'drift');
bindHold('btn-nitro', 'nitro');

function bindTap(id, fn) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.classList.add('pressed');
    fn();
  });
  ['pointerup', 'pointercancel'].forEach((ev) => el.addEventListener(ev, () => el.classList.remove('pressed')));
}
bindTap('btn-fire', fireRocket);
bindTap('btn-obstacle', dropObstacle);

const releaseAllInputs = () => Object.keys(input).forEach((k) => { input[k] = false; });
window.addEventListener('blur', releaseAllInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseAllInputs();
  else if (isPlaying) enterMobileGameMode();
});
document.addEventListener('contextmenu', (e) => e.preventDefault());

// AR'da HUD butonlarına dokunmak parkuru yerleştirme dokunuşu sayılmasın
document.querySelectorAll('.touch-controls, .hud-top, #finish-overlay').forEach((el) => {
  el.addEventListener('beforexrselect', (e) => e.preventDefault());
});

// ---------------------------------------------------------------------------
// Fizik
// ---------------------------------------------------------------------------
function updatePlayerPhysics(dt, usingNitro) {
  const stats = CAR_CLASSES[profile.carType] || CAR_CLASSES.drift;
  const fx = Math.sin(carState.rot);
  const fz = Math.cos(carState.rot);

  // Hızı arabanın ileri ve yan eksenlerine ayır
  let vF = carState.vx * fx + carState.vz * fz;
  let vL = carState.vx * fz - carState.vz * fx;

  const near = nearestOnTrack(carState.x, carState.z);
  const floorY = near.groundY;
  carState.offTrack = near.dist > track.roadWidth / 2 + 0.2;
  const grounded = carState.y <= floorY + 0.18;
  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const speedFactor = Math.min(1, Math.abs(vF) / 2.2);

  if (carState.stunTimer > 0) {
    carState.stunTimer -= dt;
    vF *= damp(0.9, dt);
    vL *= damp(0.9, dt);
    carState.roll += (0 - carState.roll) * smooth(0.85, dt);
  } else {
    if (grounded) {
      const dirSign = vF >= -0.1 ? 1 : -1;
      carState.rot += steer * (input.drift ? stats.driftTurn : stats.turn) * speedFactor * dirSign * dt;

      const accel = (input.gas ? stats.accel * (usingNitro ? 1.5 : 1) : 0) - (input.brake ? 16 : 0);
      vF += accel * dt;
    }

    // Drift: yan kayma serbest kalır; bırakınca biriken şarj kadar mini-turbo
    const drifting = input.drift && steer !== 0 && Math.abs(vF) > 3.5 && grounded;
    if (drifting) {
      carState.driftCharge = Math.min(1.5, carState.driftCharge + dt);
      carState.wasDrifting = true;
      carState.nitro = Math.min(100, carState.nitro + 25 * dt);
      carState.driftScore += Math.round(Math.abs(vF) * 18 * dt);
      ui.el.driftScore.textContent = carState.driftScore;
      if (Math.random() < 0.5) {
        spawnParticles(carState.x - fx * 0.8, 0.1, carState.z - fz * 0.8, carState.driftCharge > 0.45 ? 0x00f5ff : 0xffe600, 1, 2.5);
      }
    } else if (carState.wasDrifting) {
      if (carState.driftCharge > 0.45) {
        vF += 3 + carState.driftCharge * 2.5;
        audio.playTone(720, 0.2, 'sawtooth', 0.09);
        ui.vibrate(20);
        spawnParticles(carState.x, 0.2, carState.z, 0x00f5ff, 8, 4);
      }
      carState.driftCharge = 0;
      carState.wasDrifting = false;
    }

    if (grounded) {
      vL *= damp(input.drift ? stats.driftGrip : stats.grip, dt);
      vF *= damp(carState.offTrack ? 0.95 : 0.988, dt);
    } else {
      vL *= damp(0.99, dt);
    }

    let maxSpd = usingNitro ? stats.nitroSpeed : stats.topSpeed;
    if (carState.offTrack) maxSpd *= 0.55;
    // Mini-turbo anlık son hızı biraz aşabilir, sonra doğal olarak düşer
    if (vF > maxSpd) vF += (maxSpd - vF) * smooth(0.9, dt);
    vF = Math.max(vF, -5);

    const rollTarget = grounded ? -steer * (drifting ? 0.2 : 0.09) * speedFactor : carState.roll;
    const pitchTarget = grounded ? (input.gas ? -0.05 : 0) + (input.brake ? 0.08 : 0) : -0.12;
    carState.roll += (rollTarget - carState.roll) * smooth(0.82, dt);
    carState.pitch += (pitchTarget - carState.pitch) * smooth(0.85, dt);
  }

  // Yeni yöne göre dünya hızına geri çevir
  const nfx = Math.sin(carState.rot);
  const nfz = Math.cos(carState.rot);
  carState.vx = nfx * vF + nfz * vL;
  carState.vz = nfz * vF - nfx * vL;

  // Rampalar: sadece rampa yönünde gelirken zıplatır
  if (grounded) {
    for (const r of track.ramps) {
      const close = Math.hypot(carState.x - r.x, carState.z - r.z) < 1.25;
      const aligned = nfx * r.dirX + nfz * r.dirZ > 0.5;
      if (close && aligned && vF > 3) {
        carState.vy = stats.jump;
        ui.vibrate(25);
        audio.playTone(440, 0.18, 'sine', 0.08);
        break;
      }
    }
  }

  // 3D Yükseklik & Rampadan 2. Kata Tırmanma Fiziği
  carState.vy -= 15 * dt;
  carState.y += carState.vy * dt;
  if (carState.y < floorY) {
    if (carState.vy < -4.5) { camShake = 0.25; ui.vibrate(15); }
    carState.y = floorY;
    carState.vy = 0;
  }

  carState.x += carState.vx * dt;
  carState.z += carState.vz * dt;
  const maxX = (track.bounds && track.bounds.x) || 18.5;
  const maxZ = (track.bounds && track.bounds.z) || 13.5;
  if (Math.abs(carState.x) > maxX) { carState.x = Math.sign(carState.x) * maxX; carState.vx *= -0.4; }
  if (Math.abs(carState.z) > maxZ) { carState.z = Math.sign(carState.z) * maxZ; carState.vz *= -0.4; }

  // Kameradan Algılanan Gerçek Dünya Cisimleriyle (Masa, Bardak, Kitap) Çarpışma!
  for (const wObs of (track.worldObstacles || [])) {
    if (carState.y > (wObs.height || 1.2)) continue;
    const dx = carState.x - wObs.x;
    const dz = carState.z - wObs.z;
    const minDist = (wObs.radius || 1.1) + 0.55;
    const d = Math.hypot(dx, dz);
    if (d < minDist && d > 0.0001) {
      const nx = dx / d;
      const nz = dz / d;
      carState.x = wObs.x + nx * minDist;
      carState.z = wObs.z + nz * minDist;
      const vn = carState.vx * nx + carState.vz * nz;
      if (vn < 0) {
        carState.vx -= 1.65 * vn * nx;
        carState.vz -= 1.65 * vn * nz;
        if (carState.stunTimer <= 0) {
          carState.stunTimer = 0.3 * stats.stunMult;
          camShake = 0.4;
          ui.vibrate(45);
          audio.playTone(150, 0.16, 'square', 0.1);
          spawnParticles(carState.x, 0.35, carState.z, 0xff2a85, 8, 4.5);
        }
      }
    }
  }

  // Engel çarpışması: içinden geçme yok, dışarı it + hızı yansıt
  for (const obs of obstacles) {
    if (carState.y > 0.6) continue;
    const dx = carState.x - obs.x;
    const dz = carState.z - obs.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.9 && d > 0.0001) {
      const nx = dx / d;
      const nz = dz / d;
      carState.x = obs.x + nx * 0.9;
      carState.z = obs.z + nz * 0.9;
      const vn = carState.vx * nx + carState.vz * nz;
      if (vn < 0) {
        carState.vx -= 1.6 * vn * nx;
        carState.vz -= 1.6 * vn * nz;
        if (carState.stunTimer <= 0) {
          carState.stunTimer = 0.35 * stats.stunMult;
          camShake = 0.35;
          ui.vibrate(45);
          audio.playTone(160, 0.15, 'square', 0.09);
        }
      }
    }
  }

  carState.progress = (carState.lap - 1) + near.frac;
}

function updateCheckpoints() {
  const cp = track.checkpoints[carState.nextCp];
  if (Math.hypot(carState.x - cp.x, carState.z - cp.z) >= 2.5) return;

  audio.playTone(760, 0.12, 'sine', 0.08);
  carState.nextCp = (carState.nextCp + 1) % track.checkpoints.length;
  if (carState.nextCp !== 1) return;

  carState.lap++;
  carState.ammo = Math.min(carState.ammo + 1, 5);
  ui.el.ammo.textContent = carState.ammo;
  if (carState.lap > TOTAL_LAPS) {
    net.send({ type: 'win' });
    const isFirst = carState.rank === 1;
    finishMatch(isFirst ? '🏆 1. OLDUN!' : `🏁 ${carState.rank}. OLDUN`, isFirst ? 250 : 120);
  } else {
    ui.el.lap.textContent = `${carState.lap}/${TOTAL_LAPS}`;
    if (carState.lap === TOTAL_LAPS) ui.showTagCard('🔥 SON TUR!', 'Bas gaza!', 1300);
  }
}

function updateBot(dt) {
  if (!botCar || !raceCanMove) return;
  const playerProg = carState.progress;
  const botProg = botCar.dist / track.length - 0.012;

  if (botCar.stunTimer > 0) {
    botCar.stunTimer -= dt;
  } else {
    // Lastik bandı: çok öndeyse yavaşlar, geride kalırsa yetişir → yarış hep çekişmeli
    const gap = botProg - playerProg;
    const speed = 7.6 * (gap > 0.12 ? 0.84 : gap < -0.12 ? 1.2 : 1);
    botCar.dist += speed * dt;
  }

  const t = (botCar.dist / track.length) % 1;
  const p = track.trackCurve.getPointAt(t);
  const tan = track.trackCurve.getTangentAt(t);
  botCar.lane = 0.8 * Math.sin(botCar.dist * 0.15);
  botCar.mesh.position.set(p.x - tan.z * botCar.lane, p.y, p.z + tan.x * botCar.lane);
  botCar.mesh.rotation.y = Math.atan2(tan.x, tan.z);

  // Önündeki oyuncuya ara sıra roket atar
  botCar.fireCooldown -= dt;
  if (botCar.fireCooldown <= 0 && isPlaying) {
    const dx = carState.x - botCar.mesh.position.x;
    const dz = carState.z - botCar.mesh.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.5 && d < 7 && (dx * tan.x + dz * tan.z) / d > 0.85) {
      const rot = Math.atan2(tan.x, tan.z);
      spawnRocket(botCar.mesh.position.x + tan.x * 1.1, botCar.mesh.position.z + tan.z * 1.1, rot, 'BOT', '#ffe600');
      botCar.fireCooldown = 5 + Math.random() * 3;
    }
  }

  if (botProg >= TOTAL_LAPS && isPlaying) finishMatch('🤖 AI BOT KAZANDI', 40);
}

function updateRank() {
  let ahead = 0;
  let total = 1;
  if (botCar) {
    total++;
    if (botCar.dist / track.length - 0.012 > carState.progress) ahead++;
  }
  for (const rc of remoteCars.values()) {
    total++;
    if (rc.progress > carState.progress) ahead++;
  }
  carState.rank = ahead + 1;
  ui.el.rank.textContent = `${carState.rank}/${total}`;
}

function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.life -= dt;
    r.x += Math.sin(r.rot) * 18 * dt;
    r.z += Math.cos(r.rot) * 18 * dt;
    r.mesh.position.set(r.x, 0.35, r.z);

    let hit = false;

    // Roket engele çarparsa ikisi de yok olur
    for (let j = obstacles.length - 1; j >= 0; j--) {
      if (Math.hypot(r.x - obstacles[j].x, r.z - obstacles[j].z) < 0.7) {
        arenaRoot.remove(obstacles[j].mesh);
        obstacles.splice(j, 1);
        spawnParticles(r.x, 0.4, r.z, 0xa05aff, 10, 5);
        hit = true;
        break;
      }
    }

    if (!hit && r.ownerId === myId) {
      for (const [id, rc] of remoteCars.entries()) {
        if (Math.hypot(r.x - rc.mesh.position.x, r.z - rc.mesh.position.z) < 1.1) {
          hit = true;
          addXp(100);
          ui.vibrate(40);
          audio.playTone(220, 0.25, 'square', 0.1);
          spawnParticles(r.x, 0.4, r.z, 0xff5500, 14, 6);
          ui.showTagCard('💥 TAG!', `${profile.name} → ${id} (+100 XP)`);
          net.send({ type: 'hit', targetId: id });
          break;
        }
      }
      if (!hit && botCar && Math.hypot(r.x - botCar.mesh.position.x, r.z - botCar.mesh.position.z) < 1.1) {
        hit = true;
        botCar.stunTimer = 1.5;
        addXp(50);
        ui.vibrate(40);
        audio.playTone(220, 0.25, 'square', 0.1);
        spawnParticles(r.x, 0.4, r.z, 0xff5500, 14, 6);
        ui.showTagCard('💥 TAG!', `${profile.name} → AI BOT (+50 XP)`);
      }
    } else if (!hit && r.ownerId === 'BOT' && isPlaying && carState.y < 0.8) {
      if (Math.hypot(r.x - carState.x, r.z - carState.z) < 1.0) {
        hit = true;
        applyHit('AI BOT');
      }
    }

    if (hit || r.life <= 0) {
      arenaRoot.remove(r.mesh);
      rockets.splice(i, 1);
    }
  }
}

function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    pt.vy -= 6 * dt;
    pt.mesh.position.x += pt.vx * dt;
    pt.mesh.position.y = Math.max(0.02, pt.mesh.position.y + pt.vy * dt);
    pt.mesh.position.z += pt.vz * dt;
    pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 2));
    if (pt.life <= 0) { arenaRoot.remove(pt.mesh); particles.splice(i, 1); }
  }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    obstacles[i].life -= dt;
    if (obstacles[i].life <= 0) { arenaRoot.remove(obstacles[i].mesh); obstacles.splice(i, 1); }
  }

  track.powerups.forEach((pu) => {
    pu.mesh.rotation.y += 2.2 * dt;
    pu.mesh.rotation.x += 1.1 * dt;
    if (pu.cooldown > 0) {
      pu.cooldown -= dt;
      pu.mesh.visible = pu.cooldown <= 0;
    } else if (isPlaying && raceCanMove && Math.hypot(carState.x - pu.x, carState.z - pu.z) < 1.2) {
      pu.cooldown = 6;
      pu.mesh.visible = false;
      carState.ammo = Math.min(carState.ammo + 2, 5);
      carState.nitro = Math.min(100, carState.nitro + 35);
      ui.el.ammo.textContent = carState.ammo;
      audio.playTone(920, 0.14, 'sine', 0.09);
      ui.vibrate(25);
      ui.showTagCard('⚡ POWER-UP!', '+2 ROKET & +35 NITRO', 1000);
    }
  });

  for (const rc of remoteCars.values()) {
    const a = smooth(0.75, dt);
    rc.mesh.position.x += (rc.targetX - rc.mesh.position.x) * a;
    rc.mesh.position.y += ((rc.targetY || 0) - rc.mesh.position.y) * a;
    rc.mesh.position.z += (rc.targetZ - rc.mesh.position.z) * a;
    rc.mesh.rotation.y = rc.targetRot;
  }
}

function updateCamera(dt) {
  const showCockpit = isPlaying && camMode === 1 && !renderer.xr.isPresenting;
  if (cockpitRig) {
    cockpitRig.group.visible = showCockpit;
    const steerTarget = ((input.left ? 1 : 0) - (input.right ? 1 : 0)) * 0.95;
    wheelAngle += (steerTarget - wheelAngle) * smooth(0.75, dt);
    cockpitRig.wheel.rotation.z = wheelAngle;
  }
  if (myCarMesh) myCarMesh.visible = !showCockpit;

  if (renderer.xr.isPresenting) return; // 6DoF WebXR aktifken kamerayı ARCore yönetir

  if (isPlaying && myCarMesh) {
    const fx = Math.sin(carState.rot);
    const fz = Math.cos(carState.rot);

    if (camMode === 0) {
      // DIŞTAN — MASAÜSTÜ AR PERSPEKTİF:
      // Telefonun jiroskop yönüne & eğimine göre parkur gerçek masanın perspektifinde durur!
      let yawDelta = 0;
      let pitchDeg = 42;
      if (gyro.active) {
        let diffA = gyro.alpha - gyro.baseAlpha;
        if (diffA > 180) diffA -= 360;
        if (diffA < -180) diffA += 360;
        yawDelta = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(diffA, -70, 70));
        pitchDeg = THREE.MathUtils.clamp(Math.abs(gyro.beta), 22, 72);
      }
      const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
      const dist = 22;
      const camX = Math.sin(yawDelta) * Math.cos(pitchRad) * dist;
      const camY = Math.sin(pitchRad) * dist;
      const camZ = Math.cos(yawDelta) * Math.cos(pitchRad) * dist;
      camera.position.lerp(new THREE.Vector3(camX, camY, camZ), smooth(0.82, dt));
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake;
        camShake = Math.max(0, camShake - dt * 1.8);
      }
      camera.lookAt(0, 0, 0);
    } else if (camMode === 1) {
      // İÇTEN — 1. ŞAHIS KOKPİT: Sürücü koltuğundan sürüş
      camera.position.set(carState.x + fx * 0.15, carState.y + 0.72, carState.z + fz * 0.15);
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake * 0.4;
        camera.position.y += (Math.random() - 0.5) * camShake * 0.4;
        camShake = Math.max(0, camShake - dt * 2.0);
      }
      camera.lookAt(carState.x + fx * 10, carState.y + 0.58 - carState.pitch * 3, carState.z + fz * 10);
      camera.rotation.z += carState.roll * 0.35;
    } else {
      // TAKİP — 3. ŞAHIS ARKADAN
      const desired = new THREE.Vector3(carState.x - fx * 5.2, carState.y + 3.2, carState.z - fz * 5.2);
      camera.position.lerp(desired, smooth(0.88, dt));
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake;
        camShake = Math.max(0, camShake - dt * 1.8);
      }
      camera.lookAt(carState.x + fx * 2, carState.y + 0.4, carState.z + fz * 2);
    }
  } else if (showcaseCar) {
    showcaseCar.rotation.y += 0.65 * dt;
    camera.position.lerp(new THREE.Vector3(0, 2.6, 5.2), smooth(0.92, dt));
    camera.lookAt(0, 0.4, 0);
  }
}

// ---------------------------------------------------------------------------
// Ana döngü
// ---------------------------------------------------------------------------
let lastTime = performance.now();
let lastNetSend = 0;

function animate(now, xrFrame) {
  const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.05));
  lastTime = now;

  arWorld.update(xrFrame);

  if (isPlaying && myCarMesh) {
    const speedVal = Math.hypot(carState.vx, carState.vz);
    ui.el.speed.textContent = Math.round(speedVal * 12);
    audio.updateEngine(speedVal, raceCanMove);

    const usingNitro = raceCanMove && input.nitro && input.gas && carState.nitro > 2;
    if (usingNitro) {
      carState.nitro = Math.max(0, carState.nitro - 40 * dt);
      if (Math.random() < 0.6) {
        spawnParticles(carState.x - Math.sin(carState.rot) * 0.9, carState.y + 0.2, carState.z - Math.cos(carState.rot) * 0.9, 0x00f5ff, 1, 2);
      }
    }
    if (!renderer.xr.isPresenting) {
      camera.fov += ((usingNitro ? 70 : 60) - camera.fov) * smooth(0.88, dt);
      camera.updateProjectionMatrix();
    }
    ui.el.nitroFill.style.width = `${Math.round(carState.nitro)}%`;

    if (raceCanMove) {
      const elapsed = (now - raceStartTime) / 1000;
      ui.el.timer.textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${(elapsed % 60).toFixed(1).padStart(4, '0')}`;
      updatePlayerPhysics(dt, usingNitro);
      updateRank();
      updateCheckpoints();
    }

    myCarMesh.position.set(carState.x, carState.y, carState.z);
    myCarMesh.rotation.set(carState.pitch, carState.rot, carState.roll);

    if (now - lastNetSend > 50) {
      lastNetSend = now;
      net.send({ type: 'state', x: carState.x, y: carState.y, z: carState.z, rot: carState.rot, p: carState.progress });
    }
    ui.drawMinimap(track.trackPoints, carState, remoteCars, botCar, track.worldObstacles);
  }

  updateBot(dt);
  updateRockets(dt);
  updateEffects(dt);
  updateCamera(dt);

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

syncGarageUI();
rebuildShowcase();
renderer.setAnimationLoop(animate);
