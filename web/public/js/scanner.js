// Cihaz İçi Kamera Analizi: Masa mı / Komple Oda mı Algılama + 3D Çok Katlı Parkur Üretici

const GRID_W = 12;
const GRID_H = 8;

/**
 * Kameradan alınan kareyi analiz eder:
 * - Görüntüde geniş tekdüze yüzey (masa) baskınsa -> 'tabletop' (kompakt masa pisti)
 * - Komple oda (yüksek görsel çeşitlilik/derinlik) çekilmişse -> 'room' (geniş oda + rampalı 2. kat köprü yolu)
 */
export function scanCameraAndGenerateTrack(videoEl) {
  const detectedObstacles = [];
  let sceneMode = 'room'; // Varsayılan: kamera yoksa çok katlı oda pisti

  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const w = 120;
    const h = 80;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(videoEl, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    const cellW = Math.floor(w / GRID_W);
    const cellH = Math.floor(h / GRID_H);
    const cells = [];
    let flatCellCount = 0;

    for (let gy = 1; gy < GRID_H - 1; gy++) {
      for (let gx = 1; gx < GRID_W - 1; gx++) {
        let edgeSum = 0;
        let samples = 0;
        for (let py = gy * cellH; py < (gy + 1) * cellH - 1; py += 2) {
          for (let px = gx * cellW; px < (gx + 1) * cellW - 1; px += 2) {
            const idx = (py * w + px) * 4;
            const idxR = (py * w + (px + 1)) * 4;
            const idxD = ((py + 1) * w + px) * 4;
            const lum = data[idx] * 0.3 + data[idx + 1] * 0.59 + data[idx + 2] * 0.11;
            const lumR = data[idxR] * 0.3 + data[idxR + 1] * 0.59 + data[idxR + 2] * 0.11;
            const lumD = data[idxD] * 0.3 + data[idxD + 1] * 0.59 + data[idxD + 2] * 0.11;
            edgeSum += Math.abs(lum - lumR) + Math.abs(lum - lumD);
            samples++;
          }
        }
        const score = edgeSum / Math.max(1, samples);
        if (score < 16) flatCellCount++;
        cells.push({ gx, gy, score });
      }
    }

    // Hücrelerin %58'inden fazlası düz/tekdüze yüzeyse -> MASA çekilmiştir, değilse KOMPLE ODA!
    const flatRatio = flatCellCount / Math.max(1, cells.length);
    sceneMode = flatRatio > 0.58 ? 'tabletop' : 'room';

    const arenaX = sceneMode === 'room' ? 19 : 12.5;
    const arenaZ = sceneMode === 'room' ? 13 : 8.5;

    cells.sort((a, b) => b.score - a.score);
    const avgScore = cells.reduce((s, cell) => s + cell.score, 0) / Math.max(1, cells.length);

    for (const cell of cells) {
      if (detectedObstacles.length >= (sceneMode === 'room' ? 8 : 5)) break;
      if (cell.score < avgScore * 1.15) break;
      const worldX = ((cell.gx + 0.5) / GRID_W - 0.5) * (arenaX * 1.7);
      const worldZ = ((cell.gy + 0.5) / GRID_H - 0.5) * (arenaZ * 1.7);
      const tooClose = detectedObstacles.some((o) => Math.hypot(o.x - worldX, o.z - worldZ) < (sceneMode === 'room' ? 4.6 : 3.4));
      if (!tooClose) {
        const radius = 0.95 + Math.min(0.85, (cell.score / Math.max(1, avgScore) - 1) * 0.65);
        detectedObstacles.push({ x: worldX, z: worldZ, radius, height: 1.1 + Math.random() * 1.0 });
      }
    }
  }

  const isRoom = sceneMode === 'room';
  const arenaX = isRoom ? 19 : 12.5;
  const arenaZ = isRoom ? 13 : 8.5;

  if (detectedObstacles.length < 3) {
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.6;
      detectedObstacles.push({
        x: Math.cos(ang) * (arenaX * 0.4),
        z: Math.sin(ang) * (arenaZ * 0.4),
        radius: 1.1,
        height: 1.2
      });
    }
  }

  // 3D Waypointler [x, y, z]:
  // 'room' modunda rampayla 2. kat köprüye (y = 2.8) çıkıp inen çok katlı oda parkuru!
  const numWaypoints = isRoom ? 16 : 12;
  const waypoints = [];
  const seed = Math.random() * Math.PI * 2;

  for (let i = 0; i < numWaypoints; i++) {
    const t = (i / numWaypoints) * Math.PI * 2;
    const wave = 1 + (isRoom ? 0.28 : 0.18) * Math.sin(t * 3 + seed) + 0.14 * Math.cos(t * 2 - seed);
    let px = Math.cos(t) * (arenaX * 0.76) * wave;
    let pz = Math.sin(t) * (arenaZ * 0.76) * wave;

    // Yükseklik profili: Komple oda modunda 2 adet rampalı üst kat bölümü!
    let py = 0;
    if (isRoom) {
      if (i === 4 || i === 7) py = 1.4;       // Çıkış / iniş rampası
      else if (i === 5 || i === 6) py = 2.8;  // 2. Kat gökyüzü köprüsü
      else if (i === 12) py = 1.6;            // İkinci küçük tepe rampası
    } else {
      // Masa modunda hafif tek rampa tepesi
      if (i === 5) py = 0.9;
    }

    for (const obs of detectedObstacles) {
      const dx = px - obs.x;
      const dz = pz - obs.z;
      const d = Math.hypot(dx, dz);
      const minClear = obs.radius + 2.6;
      if (d < minClear && py < 1.5) {
        const nx = d > 0.01 ? dx / d : Math.cos(t);
        const nz = d > 0.01 ? dz / d : Math.sin(t);
        px = obs.x + nx * minClear;
        pz = obs.z + nz * minClear;
      }
    }

    px = Math.max(-arenaX + 1.5, Math.min(arenaX - 1.5, px));
    pz = Math.max(-arenaZ + 1.5, Math.min(arenaZ - 1.5, pz));
    waypoints.push([px, py, pz]);
  }

  return {
    sceneMode,
    waypoints,
    worldObstacles: detectedObstacles,
    bounds: { x: arenaX + 2.5, z: arenaZ + 2.5 }
  };
}
