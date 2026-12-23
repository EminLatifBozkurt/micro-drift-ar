// Pro 3D Araç Modelleri (Aerodinamik Çok Parçalı) & Neon Yarış Pisti Assetleri
import { TRACK_DEFS } from './config.js';

function createCheckeredTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0b0f1e';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

export function createCarMesh(parent, bodyHex, rimHex = '#ffffff', carType = 'drift') {
  const car = new THREE.Group();
  car.rotation.order = 'YXZ'; // önce yön (yaw), sonra burun (pitch), sonra yatma (roll)
  const isF1 = carType === 'f1';
  const isBuggy = carType === 'buggy';

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    emissive: bodyHex,
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.82
  });
  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x101422,
    roughness: 0.35,
    metalness: 0.75
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x050a18,
    emissive: 0x003355,
    emissiveIntensity: 0.35,
    roughness: 0.05,
    metalness: 0.95
  });
  const neonRimMat = new THREE.MeshBasicMaterial({ color: rimHex });

  const bodyW = isF1 ? 0.76 : (isBuggy ? 1.12 : 0.96);
  const bodyL = isF1 ? 2.2 : (isBuggy ? 1.6 : 1.78);
  const baseY = isBuggy ? 0.42 : 0.24;

  // Alt Şasi (Carbon)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.94, 0.12, bodyL * 0.96), darkCarbonMat);
  chassis.position.y = baseY - 0.08;
  car.add(chassis);

  // Ana Gövde + Eğimli Ön Kaput (Nose)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(bodyW, isBuggy ? 0.34 : 0.22, bodyL * 0.72), paintMat);
  mainBody.position.set(0, baseY + 0.06, -0.08);
  car.add(mainBody);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, 0.16, bodyL * 0.34), paintMat);
  hood.position.set(0, baseY + 0.01, bodyL * 0.34);
  hood.rotation.x = 0.18;
  car.add(hood);

  // Yan Hava Girişleri (Sidepods)
  [-1, 1].forEach((side) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, bodyL * 0.45), darkCarbonMat);
    pod.position.set(side * (bodyW * 0.52), baseY + 0.02, -0.05);
    car.add(pod);
  });

  // Aerodinamik Kokpit Camı
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.66, 0.22, bodyL * 0.38), glassMat);
  canopy.position.set(0, baseY + (isBuggy ? 0.32 : 0.24), -0.1);
  car.add(canopy);

  // Arka Spoiler + Destek Ayakları
  const wingH = baseY + (isBuggy ? 0.4 : 0.32);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 1.3 : bodyW + 0.14, 0.05, 0.26), paintMat);
  wing.position.set(0, wingH, -bodyL * 0.46);
  wing.rotation.x = -0.15;
  car.add(wing);

  [-0.28, 0.28].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.12), darkCarbonMat);
    strut.position.set(x, wingH - 0.11, -bodyL * 0.45);
    car.add(strut);
  });

  if (isF1) {
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.24), paintMat);
    frontWing.position.set(0, 0.12, bodyL * 0.52);
    car.add(frontWing);
  }

  // LED Far Şeridi & Arka Stop Şeridi
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.78, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: 0xe8fbff }));
  headBar.position.set(0, baseY + 0.02, bodyL * 0.51);
  car.add(headBar);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.84, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: 0xff1144 }));
  tailBar.position.set(0, baseY + 0.08, -bodyL * 0.47);
  car.add(tailBar);

  // Çift Işıklı Egzoz Borusu
  const exhaustGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.18, 10);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
  [-0.2, 0.2].forEach((x) => {
    const ex = new THREE.Mesh(exhaustGeo, exhaustMat);
    ex.position.set(x, baseY - 0.04, -bodyL * 0.5);
    car.add(ex);
  });

  // Alt Neon Underglow
  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(bodyW + 0.35, bodyL + 0.25),
    new THREE.MeshBasicMaterial({ color: bodyHex, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = 0.04;
  car.add(underglow);

  // Detaylı Lastik + Neon Jant Halkalı Tekerlekler
  const wheelR = isBuggy ? 0.32 : 0.2;
  const wheelW = isBuggy ? 0.24 : 0.16;
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(wheelR * 0.62, 0.032, 8, 16);
  rimGeo.rotateY(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0d0f14, roughness: 0.85 });

  const wx = bodyW * 0.56;
  const wz = bodyL * 0.34;
  [[-wx, wheelR, wz], [wx, wheelR, wz], [-wx, wheelR, -wz], [wx, wheelR, -wz]].forEach(([x, y, z]) => {
    const wGroup = new THREE.Group();
    wGroup.add(new THREE.Mesh(tireGeo, tireMat));
    const rim = new THREE.Mesh(rimGeo, neonRimMat);
    rim.position.x = x > 0 ? wheelW * 0.51 : -wheelW * 0.51;
    wGroup.add(rim);
    wGroup.position.set(x, y, z);
    car.add(wGroup);
  });

  parent.add(car);
  return car;
}

// 1. Şahıs (Aracın İçi) 3D Kokpit + Dönen Direksiyon + Ön Cam Çerçevesi
export function createCockpitRig(bodyHex = '#00f5ff') {
  const group = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x0d1222, roughness: 0.35, metalness: 0.75 });
  const accentMat = new THREE.MeshBasicMaterial({ color: bodyHex });

  // Ön Konsol (Dashboard)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 0.45), dashMat);
  dash.position.set(0, -0.34, -0.78);
  dash.rotation.x = 0.14;
  group.add(dash);

  // Konsol Üstü Neon Şerit (Hız/Nitro göstergesi hissi)
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.02, 0.03), accentMat);
  ledStrip.position.set(0, -0.21, -0.72);
  group.add(ledStrip);

  // Ön Kaput Ucu (Aracın rengini içeriden de görürsün)
  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.06, 0.65),
    new THREE.MeshStandardMaterial({ color: bodyHex, emissive: bodyHex, emissiveIntensity: 0.2, roughness: 0.2, metalness: 0.8 })
  );
  hood.position.set(0, -0.38, -1.32);
  hood.rotation.x = 0.08;
  group.add(hood);

  // Sol & Sağ Ön Cam Direkleri (A-Pillars)
  [-0.66, 0.66].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.75, 0.06), dashMat);
    pillar.position.set(x, 0.08, -0.76);
    pillar.rotation.z = x < 0 ? -0.18 : 0.18;
    group.add(pillar);
  });

  // Dönen 3D Yarış Direksiyonu
  const wheel = new THREE.Group();
  wheel.position.set(0, -0.26, -0.52);
  wheel.rotation.x = -0.22;

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 10, 24), dashMat);
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.028, 0.03), accentMat);
  topMarker.position.set(0, 0.145, 0);
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.02), dashMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.02), dashMat);
  spokeV.position.set(0, -0.07, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12).rotateX(Math.PI / 2), accentMat);

  wheel.add(rim, topMarker, spokeH, spokeV, hub);
  group.add(wheel);

  return { group, wheel, ledStrip };
}

export function buildTrack(parent, trackType, customData = null) {
  const trackGroup = new THREE.Group();
  const sourcePts = (customData && customData.waypoints) ? customData.waypoints : (TRACK_DEFS[trackType] || TRACK_DEFS.circuit);
  const rawPts = sourcePts.map((pt) => pt.length === 3 ? new THREE.Vector3(pt[0], pt[1], pt[2]) : new THREE.Vector3(pt[0], 0, pt[1]));
  const trackCurve = new THREE.CatmullRomCurve3(rawPts, true);
  const divisions = 180;
  const trackPoints = trackCurve.getSpacedPoints(divisions);
  const roadWidth = 3.8;

  const elevVerts = [];
  const elevIndices = [];
  const leftEdgePts = [];
  const rightEdgePts = [];
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x101830, emissive: 0x0055aa, emissiveIntensity: 0.4, metalness: 0.8 });

  for (let i = 0; i <= divisions; i++) {
    const p = trackPoints[i % divisions];
    const next = trackPoints[(i + 1) % divisions];
    const flatTan = new THREE.Vector3(next.x - p.x, 0, next.z - p.z).normalize();
    const normal = new THREE.Vector3(-flatTan.z, 0, flatTan.x);

    const left = p.clone().addScaledVector(normal, roadWidth / 2);
    const right = p.clone().addScaledVector(normal, -roadWidth / 2);

    leftEdgePts.push(new THREE.Vector3(left.x, p.y + 0.07, left.z));
    rightEdgePts.push(new THREE.Vector3(right.x, p.y + 0.07, right.z));

    // Sadece YÜKSELEN RAMPA ve 2. KAT KÖPRÜ kısımlarında yarı saydam neon köprü tabanı + ayak çiz!
    // Zemin kısımları tamamen şeffaf kalır (gerçek masa/oda zemini görünür).
    if (i < divisions && (p.y > 0.15 || next.y > 0.15)) {
      const nextNext = trackPoints[(i + 2) % divisions];
      const nTan = new THREE.Vector3(nextNext.x - next.x, 0, nextNext.z - next.z).normalize();
      const nNorm = new THREE.Vector3(-nTan.z, 0, nTan.x);
      const nLeft = next.clone().addScaledVector(nNorm, roadWidth / 2);
      const nRight = next.clone().addScaledVector(nNorm, -roadWidth / 2);

      const baseIdx = elevVerts.length / 3;
      elevVerts.push(
        left.x, p.y, left.z,
        right.x, p.y, right.z,
        nLeft.x, next.y, nLeft.z,
        nRight.x, next.y, nRight.z
      );
      elevIndices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx + 1, baseIdx + 3, baseIdx + 2);

      if (i % 12 === 0 && p.y > 0.5) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, p.y, 8), pillarMat);
        leg.position.set(p.x, p.y / 2, p.z);
        trackGroup.add(leg);
      }
    }

    if (i % 10 === 0 && i < divisions) {
      const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.55, 8);
      const pl = new THREE.Mesh(postGeo, new THREE.MeshBasicMaterial({ color: 0x00f5ff }));
      pl.position.set(left.x, p.y + 0.28, left.z);
      const pr = new THREE.Mesh(postGeo, new THREE.MeshBasicMaterial({ color: 0xff2a85 }));
      pr.position.set(right.x, p.y + 0.28, right.z);
      trackGroup.add(pl, pr);
    }
  }

  if (elevVerts.length > 0) {
    const bridgeGeo = new THREE.BufferGeometry();
    bridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(elevVerts, 3));
    bridgeGeo.setIndex(elevIndices);
    bridgeGeo.computeVertexNormals();
    trackGroup.add(new THREE.Mesh(bridgeGeo, new THREE.MeshStandardMaterial({
      color: 0x0b2244, emissive: 0x004488, emissiveIntensity: 0.45,
      transparent: true, opacity: 0.68, side: THREE.DoubleSide
    })));
  }

  // Zemin tamamen şeffaf (gerçek masa/oda) — kenarlarda neon AR yön çizgileri
  trackGroup.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(leftEdgePts),
    new THREE.LineBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.78 })
  ));
  trackGroup.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(rightEdgePts),
    new THREE.LineBasicMaterial({ color: 0xff2a85, transparent: true, opacity: 0.78 })
  ));

  for (let i = 0; i < divisions; i += 4) {
    const p1 = trackPoints[i], p2 = trackPoints[(i + 2) % divisions];
    trackGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p1.x, p1.y + 0.04, p1.z), new THREE.Vector3(p2.x, p2.y + 0.04, p2.z)]),
      new THREE.LineBasicMaterial({ color: 0x7df9ff, opacity: 0.45, transparent: true })
    ));
  }

  // Damalı Start / Finish Çizgisi
  const startP = trackCurve.getPointAt(0);
  const startTan = trackCurve.getTangentAt(0);
  const startMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, roadWidth),
    new THREE.MeshBasicMaterial({ map: createCheckeredTexture(), side: THREE.DoubleSide })
  );
  startMesh.rotation.x = -Math.PI / 2;
  startMesh.rotation.z = Math.atan2(startTan.x, startTan.z) - Math.PI / 2;
  startMesh.position.set(startP.x, 0.045, startP.z);
  trackGroup.add(startMesh);

  // Holografik Checkpoint Kapıları
  const checkpoints = [0.0, 0.25, 0.5, 0.75].map((t, idx) => {
    const p = trackCurve.getPointAt(t);
    const tan = trackCurve.getTangentAt(t);
    const group = new THREE.Group();
    const color = idx === 0 ? 0xffe600 : 0x00f5ff;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x101528, metalness: 0.8, roughness: 0.2 });
    const glowMat = new THREE.MeshBasicMaterial({ color });

    const left = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), pillarMat);
    left.position.set(-2.0, 1.1, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), pillarMat);
    right.position.set(2.0, 1.1, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.26, 0.28), glowMat);
    topBar.position.set(0, 2.2, 0);

    group.add(left, right, topBar);
    group.position.set(p.x, p.y, p.z);
    group.rotation.y = Math.atan2(tan.x, tan.z);
    trackGroup.add(group);
    return { x: p.x, y: p.y, z: p.z };
  });

  // Dönen Power-Up Kristalleri (Uzun pistte 6 adet — 3D yüksekliğe göre)
  const powerups = [0.12, 0.28, 0.45, 0.62, 0.78, 0.92].map((t) => {
    const p = trackCurve.getPointAt(t);
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe600, emissive: 0xffaa00, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.1 })
    );
    mesh.position.set(p.x, p.y + 0.68, p.z);
    trackGroup.add(mesh);
    return { mesh, x: p.x, y: p.y, z: p.z, cooldown: 0 };
  });

  // Neon Zıplama Rampaları — 3 adet, 3D yüksekliğe göre yerleşir
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xff8800, emissive: 0xff4400, emissiveIntensity: 0.6, metalness: 0.5 });
  const ramps = [0.16, 0.5, 0.82].map((t) => {
    const p = trackCurve.getPointAt(t);
    const tan = trackCurve.getTangentAt(t);
    const rotY = Math.atan2(tan.x, tan.z);
    const holder = new THREE.Group();
    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 1.9), rampMat);
    rampMesh.rotation.x = -0.22;
    rampMesh.position.y = 0.14;
    holder.add(rampMesh);
    holder.position.set(p.x, p.y, p.z);
    holder.rotation.y = rotY;
    trackGroup.add(holder);
    return { x: p.x, y: p.y, z: p.z, dirX: tan.x, dirZ: tan.z };
  });

  // Kameradan Algılanan Gerçek Dünya Cisimleri (3D Holografik Çarpışma Kutuları)
  const worldObstacles = (customData && customData.worldObstacles) ? customData.worldObstacles : [];
  const holoMat = new THREE.MeshBasicMaterial({ color: 0xff2a85, wireframe: true, transparent: true, opacity: 0.75 });
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xff2a85, emissive: 0xff0055, emissiveIntensity: 0.35, transparent: true, opacity: 0.22 });

  worldObstacles.forEach((obs) => {
    const r = obs.radius || 1.1;
    const h = obs.height || 1.3;
    const group = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), coreMat);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.04, r * 1.04, h * 1.02, 8), holoMat);
    group.add(cyl, cage);
    group.position.set(obs.x, h / 2, obs.z);
    trackGroup.add(group);
  });

  parent.add(trackGroup);
  return {
    trackGroup, trackCurve, trackPoints, checkpoints, powerups, ramps, worldObstacles,
    bounds: (customData && customData.bounds) ? customData.bounds : { x: 18.5, z: 13.5 },
    roadWidth, length: trackCurve.getLength()
  };
}
