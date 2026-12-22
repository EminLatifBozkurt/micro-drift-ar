// Micro-Drift AR — Pro Sürüm: Chase Cam, Parçacıklar, Power-Up Kutuları, Mini Harita, 3-2-1 Geri Sayım
(() => {
  const canvas = document.getElementById('game-canvas');
  const minimapCanvas = document.getElementById('minimap');
  const mmCtx = minimapCanvas.getContext('2d');
  const videoEl = document.getElementById('ar-camera');
  const lobbyEl = document.getElementById('lobby-overlay');
  const finishEl = document.getElementById('finish-overlay');
  const hudEl = document.getElementById('hud');

  const hudRoom = document.getElementById('hud-room');
  const hudLap = document.getElementById('hud-lap');
  const hudDriftScore = document.getElementById('hud-drift-score');
  const hudTimer = document.getElementById('hud-timer');
  const hudSpeed = document.getElementById('hud-speed');
  const hudAmmo = document.getElementById('hud-ammo');
  const nitroFill = document.getElementById('nitro-fill');
  const countdownEl = document.getElementById('countdown');
  const tagCardEl = document.getElementById('tag-card');
  const tagTitleEl = document.getElementById('tag-title');
  const tagSubEl = document.getElementById('tag-sub');
  const errorEl = document.getElementById('lobby-error');
  const lobbyXpEl = document.getElementById('lobby-xp');
  const lobbyXpFill = document.getElementById('lobby-xp-fill');

  // --- Araç Sınıfları & Fizik İstatistikleri ---
  const CAR_CLASSES = {
    drift: { accel: 15.5, nitroAccel: 24, turn: 2.5, driftTurn: 3.7, jump: 5.6, stunMult: 1.0 },
    buggy: { accel: 14.2, nitroAccel: 21, turn: 2.2, driftTurn: 3.1, jump: 7.4, stunMult: 0.45 },
    f1:    { accel: 18.2, nitroAccel: 29, turn: 2.6, driftTurn: 3.4, jump: 5.0, stunMult: 1.15 }
  };

  // --- Profil & Garaj ---
  const profile = {
    name: 'PILOT',
    carType: 'drift',
    trackType: 'circuit',
    bodyColor: '#00f5ff',
    rimColor: '#ffffff',
    rocketColor: '#ff5500',
    xp: Number(localStorage.getItem('microdrift_xp') || 0)
  };

  function addXp(amount) {
    profile.xp += amount;
    localStorage.setItem('microdrift_xp', String(profile.xp));
    lobbyXpEl.textContent = `${profile.xp} XP`;
    lobbyXpFill.style.width = `${Math.min(100, (profile.xp % 1000) / 10)}%`;
  }
  addXp(0);

  const inputServer = document.getElementById('input-server');
  inputServer.value = localStorage.getItem('microdrift_server') || '';

  let showcaseCar = null;
  function rebuildShowcaseCar() {
    if (showcaseCar) scene.remove(showcaseCar);
    if (!isPlaying) {
      showcaseCar = createCarMesh(profile.bodyColor, profile.rimColor, profile.carType);
      showcaseCar.position.set(0, 0.2, 0);
      showcaseCar.scale.setScalar(1.6);
    }
  }

  document.querySelectorAll('#car-tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#car-tabs .tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      profile.carType = btn.dataset.car;
      playTone(700, 0.08, 'sine', 0.06);
      rebuildShowcaseCar();
    });
  });

  document.querySelectorAll('#track-tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#track-tabs .tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      profile.trackType = btn.dataset.track;
      playTone(580, 0.08, 'sine', 0.06);
      rebuildTrack(profile.trackType);
    });
  });

  function bindSwatches(containerId, key) {
    const container = document.getElementById(containerId);
    container.querySelectorAll('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.swatch').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        profile[key] = btn.dataset.color;
        playTone(620, 0.08, 'sine', 0.06);
        rebuildShowcaseCar();
      });
    });
  }
  bindSwatches('body-swatches', 'bodyColor');
  bindSwatches('rim-swatches', 'rimColor');
  bindSwatches('rocket-swatches', 'rocketColor');

  function vibrate(pattern) {
    if (navigator.vibrate) navigator.vibrate(pattern);
  }

  // --- Prosedürel Web Audio SFX + Sürekli Dinamik Motor Sesi ---
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  let engineOsc = null;
  let engineGain = null;

  function ensureEngineAudio() {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!engineOsc) {
      engineOsc = audioCtx.createOscillator();
      engineGain = audioCtx.createGain();
      engineOsc.type = 'triangle';
      engineOsc.frequency.value = 65;
      engineGain.gain.value = 0.0001;
      engineOsc.connect(engineGain);
      engineGain.connect(audioCtx.destination);
      engineOsc.start();
    }
  }

  function updateEngineAudio(speedVal, active) {
    if (!engineOsc || !engineGain) return;
    const targetFreq = 65 + speedVal * 18;
    const targetGain = active ? Math.min(0.06, 0.015 + speedVal * 0.004) : 0.0001;
    engineOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.06);
    engineGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.08);
  }
  function playTone(freq, duration, type = 'sawtooth', vol = 0.08) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), audioCtx.currentTime + duration);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  let tagTimeout = null;
  function showTagCard(title, sub, ms = 1600) {
    tagTitleEl.textContent = title;
    tagSubEl.textContent = sub;
    tagCardEl.classList.remove('hidden');
    clearTimeout(tagTimeout);
    tagTimeout = setTimeout(() => tagCardEl.classList.add('hidden'), ms);
  }

  // --- Three.js Sahnesi ---
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 140);
  let chaseCamMode = true;
  let camShake = 0;

  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  const dirLight = new THREE.DirectionalLight(0x00f5ff, 1.3);
  dirLight.position.set(10, 20, 12);
  scene.add(dirLight);

  // --- 2 Farklı Yarış Pisti (Dinamik Oluşturma) ---
  const TRACK_DEFS = {
    circuit: [
      new THREE.Vector3(-6, 0, -6.5), new THREE.Vector3(6, 0, -6.5),
      new THREE.Vector3(9.5, 0, -2.5), new THREE.Vector3(9.5, 0, 2.5),
      new THREE.Vector3(6, 0, 6.5), new THREE.Vector3(0, 0, 5.2),
      new THREE.Vector3(-6, 0, 6.5), new THREE.Vector3(-9.5, 0, 2.5),
      new THREE.Vector3(-9.5, 0, -2.5)
    ],
    fig8: [
      new THREE.Vector3(-8, 0, -5.5), new THREE.Vector3(-2, 0, -5.5),
      new THREE.Vector3(2, 0, 5.5), new THREE.Vector3(8, 0, 5.5),
      new THREE.Vector3(9.5, 0, 0), new THREE.Vector3(8, 0, -5.5),
      new THREE.Vector3(2, 0, -5.5), new THREE.Vector3(-2, 0, 5.5),
      new THREE.Vector3(-8, 0, 5.5), new THREE.Vector3(-9.5, 0, 0)
    ]
  };

  let trackCurve = new THREE.CatmullRomCurve3(TRACK_DEFS.circuit, true);
  let trackPoints = trackCurve.getSpacedPoints(120);
  let trackGroup = new THREE.Group();
  scene.add(trackGroup);
  let checkpoints = [];

  function rebuildTrack(type) {
    scene.remove(trackGroup);
    trackGroup = new THREE.Group();
    scene.add(trackGroup);

    trackCurve = new THREE.CatmullRomCurve3(TRACK_DEFS[type] || TRACK_DEFS.circuit, true);
    trackPoints = trackCurve.getSpacedPoints(120);

    const divisions = 120;
    const roadWidth = 3.5;
    const vertices = [], indices = [], leftEdgePts = [], rightEdgePts = [];

    for (let i = 0; i <= divisions; i++) {
      const p = trackPoints[i % divisions];
      const next = trackPoints[(i + 1) % divisions];
      const tangent = new THREE.Vector3().subVectors(next, p).normalize();
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);

      const left = p.clone().addScaledVector(normal, roadWidth / 2);
      const right = p.clone().addScaledVector(normal, -roadWidth / 2);

      vertices.push(left.x, 0.02, left.z, right.x, 0.02, right.z);
      leftEdgePts.push(new THREE.Vector3(left.x, 0.06, left.z));
      rightEdgePts.push(new THREE.Vector3(right.x, 0.06, right.z));

      if (i < divisions) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();
    trackGroup.add(new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({
      color: 0x181d34, roughness: 0.7, metalness: 0.25, side: THREE.DoubleSide
    })));

    trackGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftEdgePts), new THREE.LineBasicMaterial({ color: 0x00f5ff })));
    trackGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightEdgePts), new THREE.LineBasicMaterial({ color: 0xff2a85 })));

    for (let i = 0; i < divisions; i += 4) {
      const p1 = trackPoints[i], p2 = trackPoints[(i + 2) % divisions];
      trackGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p1.x, 0.05, p1.z), new THREE.Vector3(p2.x, 0.05, p2.z)]),
        new THREE.LineBasicMaterial({ color: 0xffffff, opacity: 0.5, transparent: true })
      ));
    }

    const startP = trackCurve.getPointAt(0);
    const startMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, roadWidth),
      new THREE.MeshBasicMaterial({ color: 0xffe600, side: THREE.DoubleSide })
    );
    startMesh.rotation.x = -Math.PI / 2;
    startMesh.position.set(startP.x, 0.04, startP.z);
    trackGroup.add(startMesh);

    checkpoints = [0.0, 0.25, 0.5, 0.75].map((t, idx) => {
      const p = trackCurve.getPointAt(t);
      const tan = trackCurve.getTangentAt(t);
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: idx === 0 ? 0xffe600 : 0x00f5ff });
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.9, 0.25), mat);
      left.position.set(-1.9, 0.95, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.9, 0.25), mat);
      right.position.set(1.9, 0.95, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.22, 0.25), mat);
      top.position.set(0, 1.9, 0);
      group.add(left, right, top);
      group.position.set(p.x, 0, p.z);
      group.rotation.y = Math.atan2(tan.x, tan.z);
      trackGroup.add(group);
      return { x: p.x, z: p.z };
    });
  }
  rebuildTrack('circuit');

  // Zıplama Rampaları
  const ramps = [
    { x: 0, z: -6.5, rotY: Math.PI / 2 },
    { x: 0, z: 5.4, rotY: -Math.PI / 2 }
  ];
  ramps.forEach((r) => {
    const rampMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.25, 1.8),
      new THREE.MeshStandardMaterial({ color: 0xff9900, emissive: 0xff5500, emissiveIntensity: 0.5 })
    );
    rampMesh.position.set(r.x, 0.14, r.z);
    rampMesh.rotation.set(0.22, r.rotY, 0);
    scene.add(rampMesh);
  });

  // Dönen Power-Up Kutuları (Roket + Nitro doldurur)
  const powerups = [0.15, 0.42, 0.65, 0.88].map((t) => {
    const p = trackCurve.getPointAt(t);
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe600, emissive: 0xffaa00, emissiveIntensity: 0.6, wireframe: false })
    );
    mesh.position.set(p.x, 0.65, p.z);
    scene.add(mesh);
    return { mesh, x: p.x, z: p.z, cooldown: 0 };
  });

  // Parçacık Sistemi (Drift kıvılcımları, nitro alevi, patlama)
  const particles = [];
  function spawnParticles(x, y, z, colorHex, count = 6, speed = 3.5) {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed,
        vy: Math.random() * speed * 0.8,
        vz: (Math.random() - 0.5) * speed,
        life: 0.35 + Math.random() * 0.25
      });
    }
  }

  const obstacles = [];
  function spawnObstacle(x, z) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.75, 0.85),
      new THREE.MeshStandardMaterial({ color: 0xa05aff, emissive: 0x6a00ff, emissiveIntensity: 0.55 })
    );
    mesh.position.set(x, 0.38, z);
    scene.add(mesh);
    obstacles.push({ mesh, x, z });
    playTone(300, 0.12, 'triangle', 0.08);
  }

  // 3 Farklı 3D Araç Modeli (Drift, Buggy, Hyper F1)
  function createCarMesh(bodyHex, rimHex = '#ffffff', carType = 'drift') {
    const car = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, emissive: bodyHex, emissiveIntensity: 0.3, roughness: 0.2, metalness: 0.7 });

    const isF1 = carType === 'f1';
    const isBuggy = carType === 'buggy';

    const bodyW = isF1 ? 0.72 : (isBuggy ? 1.1 : 0.95);
    const bodyH = isBuggy ? 0.45 : (isF1 ? 0.22 : 0.32);
    const bodyL = isF1 ? 2.1 : (isBuggy ? 1.55 : 1.7);

    const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyL), bodyMat);
    body.position.y = isBuggy ? 0.44 : 0.28;
    car.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 0.72, 0.24, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x0b0f1e, roughness: 0.1, metalness: 0.9 })
    );
    cabin.position.set(0, isBuggy ? 0.72 : 0.5, -0.08);
    car.add(cabin);

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(isF1 ? 1.25 : 0.98, 0.06, 0.26),
      new THREE.MeshStandardMaterial({ color: bodyHex, emissive: bodyHex, emissiveIntensity: 0.55 })
    );
    wing.position.set(0, isBuggy ? 0.78 : 0.56, -bodyL * 0.46);
    car.add(wing);

    if (isF1) {
      const frontWing = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.25), bodyMat);
      frontWing.position.set(0, 0.14, bodyL * 0.48);
      car.add(frontWing);
    }

    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    [-bodyW * 0.32, bodyW * 0.32].forEach((x) => {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.06), headMat);
      h.position.set(x, isBuggy ? 0.46 : 0.32, bodyL * 0.5 + 0.02);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.06), tailMat);
      t.position.set(x, isBuggy ? 0.46 : 0.32, -bodyL * 0.5 - 0.02);
      car.add(h, t);
    });

    const underglow = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyW + 0.25, bodyL + 0.15),
      new THREE.MeshBasicMaterial({ color: bodyHex, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.y = 0.05;
    car.add(underglow);

    const wheelR = isBuggy ? 0.3 : 0.19;
    const wheelW = isBuggy ? 0.24 : 0.16;
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshBasicMaterial({ color: rimHex });
    const wx = bodyW * 0.55;
    const wz = bodyL * 0.33;
    [[-wx, wheelR, wz], [wx, wheelR, wz], [-wx, wheelR, -wz], [wx, wheelR, -wz]].forEach(([x, y, z]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(x, y, z);
      car.add(w);
    });

    scene.add(car);
    return car;
  }

  // --- Oyun Durumu ---
  let ws = null;
  let myId = 'SOLO';
  let isPlaying = false;
  let raceCanMove = false;
  let raceStartTime = 0;
  let myCarMesh = null;
  const remoteCars = new Map();
  const rockets = [];
  let botCar = null;

  const carState = {
    x: -6, y: 0, z: -6.5, rot: Math.PI / 2,
    vx: 0, vy: 0, vz: 0,
    ammo: 3, lap: 1, nextCp: 1,
    nitro: 60, driftScore: 0, stunTimer: 0, lastFire: 0, lastObs: 0
  };

  const input = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };

  function spawnRocket(x, z, rot, ownerId, colorHex = '#ff5500') {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    mesh.position.set(x, 0.35, z);
    scene.add(mesh);
    rockets.push({ mesh, x, z, rot, ownerId, life: 2.5 });
    playTone(540, 0.18, 'sawtooth', 0.09);
  }

  function fireRocket() {
    const now = performance.now() / 1000;
    if (!isPlaying || !raceCanMove || carState.ammo <= 0 || now - carState.lastFire < 0.7) return;
    carState.lastFire = now;
    carState.ammo--;
    hudAmmo.textContent = carState.ammo;
    vibrate(30);

    const sx = carState.x + Math.sin(carState.rot) * 1.1;
    const sz = carState.z + Math.cos(carState.rot) * 1.1;
    spawnRocket(sx, sz, carState.rot, myId, profile.rocketColor);

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'rocket', x: sx, z: sz, rot: carState.rot, color: profile.rocketColor }));
    }
  }

  function dropObstacle() {
    const now = performance.now() / 1000;
    if (!isPlaying || !raceCanMove || now - carState.lastObs < 2.0) return;
    carState.lastObs = now;
    vibrate(25);
    const ox = carState.x - Math.sin(carState.rot) * 1.4;
    const oz = carState.z - Math.cos(carState.rot) * 1.4;
    spawnObstacle(ox, oz);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'obstacle', x: ox, z: oz }));
    }
  }

  // Kamera & AR Butonları
  document.getElementById('btn-cam-toggle').addEventListener('click', () => {
    chaseCamMode = !chaseCamMode;
    showTagCard(chaseCamMode ? '🎥 TAKİP KAMERASI' : '🛸 MASAÜSTÜ AR KAMERA', 'Kamera açısı değiştirildi', 1000);
  });

  let arStream = null;
  document.getElementById('btn-ar-toggle').addEventListener('click', async () => {
    if (arStream) {
      arStream.getTracks().forEach(t => t.stop());
      arStream = null;
      videoEl.style.display = 'none';
      return;
    }
    try {
      arStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      videoEl.srcObject = arStream;
      videoEl.style.display = 'block';
    } catch {
      showTagCard('📷 KAMERA YOK', 'Cihazda kamera izni alınamadı', 2000);
    }
  });

  function startCountdown() {
    raceCanMove = false;
    let step = 3;
    countdownEl.classList.remove('hidden');
    const tick = () => {
      if (step > 0) {
        countdownEl.textContent = String(step);
        playTone(440, 0.14, 'sine', 0.09);
        step--;
        setTimeout(tick, 750);
      } else {
        countdownEl.textContent = 'BAŞLA!';
        playTone(880, 0.25, 'sine', 0.11);
        raceCanMove = true;
        raceStartTime = performance.now();
        setTimeout(() => countdownEl.classList.add('hidden'), 650);
      }
    };
    tick();
  }

  function finishMatch(title, xpReward) {
    isPlaying = false;
    raceCanMove = false;
    addXp(xpReward);
    document.getElementById('finish-title').textContent = title;
    document.getElementById('finish-xp').textContent = `+${xpReward} XP KAZANILDI`;
    finishEl.classList.remove('hidden');
    vibrate([60, 40, 100]);
  }

  function resetRacePositions() {
    const startP = trackCurve.getPointAt(0);
    carState.x = startP.x; carState.y = 0; carState.z = startP.z - 0.6;
    carState.vx = 0; carState.vy = 0; carState.vz = 0;
    carState.rot = Math.PI / 2;
    carState.lap = 1; carState.nextCp = 1; carState.ammo = 3; carState.nitro = 60; carState.driftScore = 0;
    hudLap.textContent = '1/3';
    hudAmmo.textContent = '3';
    hudDriftScore.textContent = '0';
    hudTimer.textContent = '00:00.0';
    finishEl.classList.add('hidden');
    isPlaying = true;
    ensureEngineAudio();
    startCountdown();
  }

  document.getElementById('btn-rematch').onclick = resetRacePositions;
  document.getElementById('btn-back-lobby').onclick = () => {
    finishEl.classList.add('hidden');
    hudEl.classList.add('hidden');
    lobbyEl.classList.remove('hidden');
    if (myCarMesh) { scene.remove(myCarMesh); myCarMesh = null; }
    if (botCar) { scene.remove(botCar.mesh); botCar = null; }
    if (ws) { ws.close(); ws = null; }
    updateEngineAudio(0, false);
    rebuildShowcaseCar();
  };

  function connectAndStart(mode, roomCode = '') {
    errorEl.textContent = '';
    profile.name = (document.getElementById('input-name').value || 'PILOT').trim().toUpperCase();
    const customServer = inputServer.value.trim();
    if (customServer) localStorage.setItem('microdrift_server', customServer);

    if (mode === 'solo') {
      startGame('SOLO + BOT', 0, true);
      return;
    }

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = customServer
      ? (customServer.startsWith('ws') ? customServer : `${proto}://${customServer}`)
      : `${proto}://${location.host}`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => ws.send(JSON.stringify({ type: mode === 'create' ? 'create_room' : 'join_room', roomCode }));

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'error') { errorEl.textContent = msg.message; ws.close(); }
      else if (msg.type === 'joined') {
        myId = msg.clientId;
        startGame(msg.roomCode, msg.spawnIndex, false);
        msg.players.forEach(p => addRemotePlayer(p.id, p.color, p.spawnIndex));
      } else if (msg.type === 'player_joined') {
        addRemotePlayer(msg.id, msg.color, msg.spawnIndex);
        showTagCard('⚡ YENİ RAKİP', `${msg.id} odaya katıldı`, 1400);
      } else if (msg.type === 'player_left') {
        const rc = remoteCars.get(msg.id);
        if (rc) { scene.remove(rc.mesh); remoteCars.delete(msg.id); }
      } else if (msg.type === 'state') {
        const rc = remoteCars.get(msg.id);
        if (rc) { rc.targetX = msg.x; rc.targetY = msg.y || 0; rc.targetZ = msg.z; rc.targetRot = msg.rot; }
      } else if (msg.type === 'rocket') {
        spawnRocket(msg.x, msg.z, msg.rot, msg.id, msg.color || '#ff5500');
      } else if (msg.type === 'obstacle') {
        spawnObstacle(msg.x, msg.z);
      } else if (msg.type === 'hit' && msg.targetId === myId) {
        carState.stunTimer = 1.1;
        camShake = 0.6;
        vibrate([80, 40, 80]);
        playTone(140, 0.35, 'square', 0.12);
        spawnParticles(carState.x, 0.4, carState.z, 0xff2a85, 14, 6);
        showTagCard('💥 VURULDUN!', `${msg.id} seni roketle vurdu!`, 1400);
      } else if (msg.type === 'win') {
        finishMatch(`🏆 KAZANAN: ${msg.id}`, 100);
      }
    };

    ws.onerror = () => { errorEl.textContent = 'Sunucuya bağlanılamadı!'; };
  }

  function addRemotePlayer(id, color, spawnIndex) {
    if (remoteCars.has(id)) return;
    const mesh = createCarMesh(color, '#ffffff');
    const startP = trackCurve.getPointAt(0);
    mesh.position.set(startP.x, 0, startP.z + spawnIndex * 1.1);
    remoteCars.set(id, { mesh, targetX: startP.x, targetY: 0, targetZ: startP.z + spawnIndex * 1.1, targetRot: Math.PI / 2 });
  }

  function startGame(roomLabel, spawnIndex, spawnBot) {
    if (showcaseCar) { scene.remove(showcaseCar); showcaseCar = null; }
    lobbyEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    hudRoom.textContent = roomLabel;
    myCarMesh = createCarMesh(profile.bodyColor, profile.rimColor, profile.carType);
    if (spawnBot) botCar = { mesh: createCarMesh('#ff2a85', '#ffe600', 'f1'), t: 0.01, speed: 0.088, stunTimer: 0 };
    resetRacePositions();
  }

  document.getElementById('btn-create').onclick = () => connectAndStart('create');
  document.getElementById('btn-join').onclick = () => connectAndStart('join', document.getElementById('input-code').value);
  document.getElementById('btn-solo').onclick = () => connectAndStart('solo');

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = true;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') input.gas = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') input.brake = true;
    if (e.code === 'Space') input.drift = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.nitro = true;
    if (e.code === 'KeyF') fireRocket();
    if (e.code === 'KeyE') dropObstacle();
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') input.gas = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') input.brake = false;
    if (e.code === 'Space') input.drift = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.nitro = false;
  });

  function bindTouch(id, key) {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); input[key] = true; });
    el.addEventListener('pointerup', () => { input[key] = false; });
    el.addEventListener('pointerleave', () => { input[key] = false; });
  }
  bindTouch('btn-left', 'left');
  bindTouch('btn-right', 'right');
  bindTouch('btn-gas', 'gas');
  bindTouch('btn-drift', 'drift');
  bindTouch('btn-nitro', 'nitro');
  document.getElementById('btn-fire').addEventListener('pointerdown', (e) => { e.preventDefault(); fireRocket(); });
  document.getElementById('btn-obstacle').addEventListener('pointerdown', (e) => { e.preventDefault(); dropObstacle(); });

  // Mini Harita Çizimi
  function drawMinimap() {
    mmCtx.clearRect(0, 0, 120, 100);
    mmCtx.strokeStyle = 'rgba(0, 245, 255, 0.55)';
    mmCtx.lineWidth = 3;
    mmCtx.beginPath();
    trackPoints.forEach((p, idx) => {
      const mx = 60 + p.x * 4.6;
      const my = 50 + p.z * 4.6;
      if (idx === 0) mmCtx.moveTo(mx, my);
      else mmCtx.lineTo(mx, my);
    });
    mmCtx.closePath();
    mmCtx.stroke();

    const drawDot = (x, z, color, r = 3.5) => {
      mmCtx.fillStyle = color;
      mmCtx.beginPath();
      mmCtx.arc(60 + x * 4.6, 50 + z * 4.6, r, 0, Math.PI * 2);
      mmCtx.fill();
    };

    for (const rc of remoteCars.values()) drawDot(rc.mesh.position.x, rc.mesh.position.z, '#ff2a85', 3);
    if (botCar) drawDot(botCar.mesh.position.x, botCar.mesh.position.z, '#ff2a85', 3);
    if (myCarMesh) drawDot(carState.x, carState.z, '#39ff14', 4);
  }

  // --- Ana Oyun Döngüsü ---
  let lastTime = performance.now();
  let lastNetSend = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Power-up Kutuları Döndür & Topla
    powerups.forEach((pu) => {
      pu.mesh.rotation.y += 2.2 * dt;
      pu.mesh.rotation.x += 1.1 * dt;
      if (pu.cooldown > 0) {
        pu.cooldown -= dt;
        pu.mesh.visible = pu.cooldown <= 0;
      } else if (isPlaying && Math.hypot(carState.x - pu.x, carState.z - pu.z) < 1.2) {
        pu.cooldown = 6;
        pu.mesh.visible = false;
        carState.ammo = Math.min(carState.ammo + 2, 5);
        carState.nitro = Math.min(100, carState.nitro + 35);
        hudAmmo.textContent = carState.ammo;
        playTone(920, 0.14, 'sine', 0.09);
        vibrate(25);
        showTagCard('⚡ POWER-UP!', '+2 ROKET & +35 NITRO', 1000);
      }
    });

    if (isPlaying && myCarMesh) {
      if (raceCanMove) {
        const elapsed = (now - raceStartTime) / 1000;
        const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const secs = (elapsed % 60).toFixed(1).padStart(4, '0');
        hudTimer.textContent = `${mins}:${secs}`;
      }

      const speedVal = Math.hypot(carState.vx, carState.vz);
      hudSpeed.textContent = Math.round(speedVal * 12);
      updateEngineAudio(speedVal, raceCanMove);

      const usingNitro = raceCanMove && input.nitro && carState.nitro > 2 && input.gas;
      if (usingNitro) {
        carState.nitro = Math.max(0, carState.nitro - 40 * dt);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 70, 0.14);
        if (Math.random() < 0.6) {
          spawnParticles(carState.x - Math.sin(carState.rot) * 0.9, carState.y + 0.2, carState.z - Math.cos(carState.rot) * 0.9, 0x00f5ff, 1, 2);
        }
      } else {
        if (raceCanMove && input.drift && speedVal > 2.5) {
          carState.nitro = Math.min(100, carState.nitro + 25 * dt);
          carState.driftScore += Math.round(speedVal * 18 * dt);
          hudDriftScore.textContent = carState.driftScore;
          if (Math.random() < 0.5) {
            spawnParticles(carState.x, 0.1, carState.z, 0xffe600, 1, 2.5);
          }
        }
        camera.fov = THREE.MathUtils.lerp(camera.fov, 60, 0.1);
      }
      camera.updateProjectionMatrix();
      nitroFill.style.width = `${Math.round(carState.nitro)}%`;

      if (raceCanMove) {
        const stats = CAR_CLASSES[profile.carType] || CAR_CLASSES.drift;
        if (carState.stunTimer > 0) {
          carState.stunTimer -= dt;
          carState.vx *= 0.9;
          carState.vz *= 0.9;
        } else {
          const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
          carState.rot += steer * (input.drift ? stats.driftTurn : stats.turn) * dt;
          const accel = (input.gas ? (usingNitro ? stats.nitroAccel : stats.accel) : 0) - (input.brake ? 10 : 0);
          carState.vx += Math.sin(carState.rot) * accel * dt;
          carState.vz += Math.cos(carState.rot) * accel * dt;
          const friction = input.drift ? 0.975 : 0.94;
          carState.vx *= friction;
          carState.vz *= friction;
        }

        ramps.forEach((r) => {
          if (carState.y <= 0.05 && Math.hypot(carState.x - r.x, carState.z - r.z) < 1.3 && speedVal > 3) {
            carState.vy = stats.jump;
            vibrate(25);
            playTone(440, 0.18, 'sine', 0.08);
          }
        });

        carState.vy -= 14 * dt;
        carState.y += carState.vy * dt;
        if (carState.y < 0) {
          if (carState.vy < -3) camShake = 0.25;
          carState.y = 0; carState.vy = 0;
        }

        carState.x = THREE.MathUtils.clamp(carState.x + carState.vx * dt, -11.5, 11.5);
        carState.z = THREE.MathUtils.clamp(carState.z + carState.vz * dt, -9.5, 9.5);

        for (const obs of obstacles) {
          if (carState.y < 0.6 && Math.hypot(carState.x - obs.x, carState.z - obs.z) < 0.9) {
            carState.vx *= -0.6; carState.vz *= -0.6;
            carState.stunTimer = 0.4 * stats.stunMult; camShake = 0.35;
            vibrate(45); playTone(160, 0.15, 'square', 0.09);
          }
        }
      }

      myCarMesh.position.set(carState.x, carState.y, carState.z);
      myCarMesh.rotation.y = carState.rot;

      // Dinamik Chase Cam vs Masaüstü AR Kamera
      if (chaseCamMode) {
        const desiredPos = new THREE.Vector3(
          carState.x - Math.sin(carState.rot) * 5.2,
          carState.y + 3.2,
          carState.z - Math.cos(carState.rot) * 5.2
        );
        camera.position.lerp(desiredPos, 0.12);
        if (camShake > 0) {
          camera.position.x += (Math.random() - 0.5) * camShake;
          camera.position.y += (Math.random() - 0.5) * camShake;
          camShake = Math.max(0, camShake - dt * 1.8);
        }
        camera.lookAt(carState.x + Math.sin(carState.rot) * 2, carState.y + 0.4, carState.z + Math.cos(carState.rot) * 2);
      } else {
        camera.position.lerp(new THREE.Vector3(0, 14, 15), 0.1);
        camera.lookAt(0, 0, 0);
      }

      const targetCp = checkpoints[carState.nextCp];
      if (Math.hypot(carState.x - targetCp.x, carState.z - targetCp.z) < 2.5) {
        playTone(760, 0.12, 'sine', 0.08);
        carState.nextCp = (carState.nextCp + 1) % checkpoints.length;
        if (carState.nextCp === 1) {
          carState.lap++;
          carState.ammo = Math.min(carState.ammo + 1, 5);
          hudAmmo.textContent = carState.ammo;
          if (carState.lap > 3) {
            if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'win' }));
            finishMatch('🏆 YARIŞI KAZANDIN!', 250);
          } else {
            hudLap.textContent = `${carState.lap}/3`;
          }
        }
      }

      if (ws && ws.readyState === WebSocket.OPEN && now - lastNetSend > 50) {
        lastNetSend = now;
        ws.send(JSON.stringify({ type: 'state', x: carState.x, y: carState.y, z: carState.z, rot: carState.rot }));
      }
      drawMinimap();
    } else if (showcaseCar) {
      // Lobide 3D Garaj Vitrini Dönüşü
      showcaseCar.rotation.y += 0.65 * dt;
      camera.position.lerp(new THREE.Vector3(0, 2.6, 5.2), 0.08);
      camera.lookAt(0, 0.4, 0);
    }

    if (botCar && raceCanMove) {
      if (botCar.stunTimer > 0) botCar.stunTimer -= dt;
      else {
        botCar.t = (botCar.t + botCar.speed * dt) % 1;
        const p = trackCurve.getPointAt(botCar.t);
        const tan = trackCurve.getTangentAt(botCar.t);
        botCar.mesh.position.set(p.x, 0, p.z);
        botCar.mesh.rotation.y = Math.atan2(tan.x, tan.z);
      }
    }

    for (const rc of remoteCars.values()) {
      rc.mesh.position.x = THREE.MathUtils.lerp(rc.mesh.position.x, rc.targetX, 0.25);
      rc.mesh.position.y = THREE.MathUtils.lerp(rc.mesh.position.y, rc.targetY || 0, 0.25);
      rc.mesh.position.z = THREE.MathUtils.lerp(rc.mesh.position.z, rc.targetZ, 0.25);
      rc.mesh.rotation.y = rc.targetRot;
    }

    // Parçacık Güncelleme
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 2));
      if (pt.life <= 0) { scene.remove(pt.mesh); particles.splice(i, 1); }
    }

    // Roket Güncelleme
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.life -= dt;
      r.x += Math.sin(r.rot) * 18 * dt;
      r.z += Math.cos(r.rot) * 18 * dt;
      r.mesh.position.set(r.x, 0.35, r.z);

      let hit = false;
      if (r.ownerId === myId) {
        for (const [id, rc] of remoteCars.entries()) {
          if (Math.hypot(r.x - rc.mesh.position.x, r.z - rc.mesh.position.z) < 1.1) {
            hit = true; addXp(100); vibrate(40);
            playTone(220, 0.25, 'square', 0.1);
            spawnParticles(r.x, 0.4, r.z, 0xff5500, 14, 6);
            showTagCard('💥 TAG!', `${profile.name} → ${id} (+100 XP)`);
            if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'hit', targetId: id }));
            break;
          }
        }
        if (!hit && botCar && Math.hypot(r.x - botCar.mesh.position.x, r.z - botCar.mesh.position.z) < 1.1) {
          hit = true; botCar.stunTimer = 1.5; addXp(50); vibrate(40);
          playTone(220, 0.25, 'square', 0.1);
          spawnParticles(r.x, 0.4, r.z, 0xff5500, 14, 6);
          showTagCard('💥 TAG!', `${profile.name} → AI BOT (+50 XP)`);
        }
      }

      if (hit || r.life <= 0) { scene.remove(r.mesh); rockets.splice(i, 1); }
    }

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  rebuildShowcaseCar();
  requestAnimationFrame(animate);
})();
