// Cihaz İçi Kamera Görüntü İşleme (Gerçek Eşya Algılama) & Dinamik Uzun 3D Parkur Üretici

const GRID_W = 12;
const GRID_H = 8;
const ARENA_X = 16; // Geniş ve uzun pist alanı (-16..+16)
const ARENA_Z = 11; // (-11..+11)

/**
 * Canlı arka kamera görüntüsünden bir kare çeker,
 * yüksek kenar/kontrast yoğunluğu olan bölgeleri gerçek dünya engeli (masa, bardak, kitap vb.)
 * olarak algılar ve bu engellerin arasından geçen benzersiz, uzun bir 3D parkur üretir.
 */
export function scanCameraAndGenerateTrack(videoEl) {
  const detectedObstacles = [];

  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const w = 120;
    const h = 80;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(videoEl, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    // 1. Her hücre için Sobel benzeri kenar/kontrast enerjisi hesapla
    const cellW = Math.floor(w / GRID_W);
    const cellH = Math.floor(h / GRID_H);
    const cells = [];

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
        const worldX = ((gx + 0.5) / GRID_W - 0.5) * (ARENA_X * 1.75);
        const worldZ = ((gy + 0.5) / GRID_H - 0.5) * (ARENA_Z * 1.75);
        cells.push({ gx, gy, score, x: worldX, z: worldZ });
      }
    }

    // En belirgin 6–8 gerçek cismi seç (birbirine çok yakın olanları ele)
    cells.sort((a, b) => b.score - a.score);
    const avgScore = cells.reduce((s, c) => s + c.score, 0) / Math.max(1, cells.length);

    for (const cell of cells) {
      if (detectedObstacles.length >= 7) break;
      if (cell.score < avgScore * 1.15) break;
      const tooClose = detectedObstacles.some((o) => Math.hypot(o.x - cell.x, o.z - cell.z) < 4.2);
      if (!tooClose) {
        const radius = 1.0 + Math.min(0.8, (cell.score / Math.max(1, avgScore) - 1) * 0.7);
        detectedObstacles.push({ x: cell.x, z: cell.z, radius, height: 1.0 + Math.random() * 0.9 });
      }
    }
  }

  // Kamera yoksa veya tamamen düz boş duvarsa 4 rastgele sanal engel koy
  if (detectedObstacles.length < 3) {
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.6;
      detectedObstacles.push({
        x: Math.cos(ang) * (5 + Math.random() * 4),
        z: Math.sin(ang) * (3.5 + Math.random() * 2.5),
        radius: 1.15,
        height: 1.2
      });
    }
  }

  // 2. Algılanan gerçek cisimlerin arasından kıvrılarak geçen UZUN (14 noktalı) kapalı pist üret
  const numWaypoints = 14;
  const waypoints = [];
  const seed = Math.random() * Math.PI * 2;

  for (let i = 0; i < numWaypoints; i++) {
    const t = (i / numWaypoints) * Math.PI * 2;
    // Dalgalı, uzun ve keyifli virajlar (her taramada farklı!)
    const wave = 1 + 0.24 * Math.sin(t * 3 + seed) + 0.14 * Math.cos(t * 2 - seed);
    let px = Math.cos(t) * (ARENA_X * 0.76) * wave;
    let pz = Math.sin(t) * (ARENA_Z * 0.78) * wave;

    // Yol noktası algılanan bir gerçek cisme çok yakınsa onu güvenli şekilde dışarı/içeri it
    for (const obs of detectedObstacles) {
      const dx = px - obs.x;
      const dz = pz - obs.z;
      const d = Math.hypot(dx, dz);
      const minClear = obs.radius + 2.7;
      if (d < minClear) {
        const nx = d > 0.01 ? dx / d : Math.cos(t);
        const nz = d > 0.01 ? dz / d : Math.sin(t);
        px = obs.x + nx * minClear;
        pz = obs.z + nz * minClear;
      }
    }

    px = Math.max(-ARENA_X + 1.5, Math.min(ARENA_X - 1.5, px));
    pz = Math.max(-ARENA_Z + 1.5, Math.min(ARENA_Z - 1.5, pz));
    waypoints.push([px, pz]);
  }

  return {
    waypoints,
    worldObstacles: detectedObstacles,
    bounds: { x: ARENA_X + 2.5, z: ARENA_Z + 2.5 }
  };
}
