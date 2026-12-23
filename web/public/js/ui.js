// Lobi, garaj, HUD, mini harita, tag card ve titreşim yönetimi

export class UIManager {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      lobby: $('lobby-overlay'),
      finish: $('finish-overlay'),
      hud: $('hud'),
      minimap: $('minimap'),
      room: $('hud-room'),
      ping: $('hud-ping'),
      rank: $('hud-rank'),
      lap: $('hud-lap'),
      driftScore: $('hud-drift-score'),
      timer: $('hud-timer'),
      speed: $('hud-speed'),
      ammo: $('hud-ammo'),
      nitroFill: $('nitro-fill'),
      countdown: $('countdown'),
      tagCard: $('tag-card'),
      tagTitle: $('tag-title'),
      tagSub: $('tag-sub'),
      error: $('lobby-error'),
      xpText: $('lobby-xp'),
      xpLevel: $('lobby-level'),
      xpFill: $('lobby-xp-fill'),
      inputName: $('input-name'),
      inputCode: $('input-code'),
      inputServer: $('input-server'),
      finishTitle: $('finish-title'),
      finishXp: $('finish-xp')
    };
    this.mmCtx = this.el.minimap.getContext('2d');
    this.tagTimer = null;
  }

  vibrate(pattern) {
    if (navigator.vibrate) navigator.vibrate(pattern);
  }

  updateXp(xp) {
    const level = Math.floor(xp / 1000) + 1;
    this.el.xpLevel.textContent = `SEVİYE ${level}`;
    this.el.xpText.textContent = `${xp} XP`;
    this.el.xpFill.style.width = `${(xp % 1000) / 10}%`;
  }

  showError(msg) {
    this.el.error.textContent = msg;
  }

  showTagCard(title, sub, ms = 1600) {
    this.el.tagTitle.textContent = title;
    this.el.tagSub.textContent = sub;
    this.el.tagCard.classList.remove('hidden');
    clearTimeout(this.tagTimer);
    this.tagTimer = setTimeout(() => this.el.tagCard.classList.add('hidden'), ms);
  }

  showLobby() {
    this.el.finish.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.el.lobby.classList.remove('hidden');
  }

  showHud(roomLabel) {
    this.el.lobby.classList.add('hidden');
    this.el.finish.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.room.textContent = roomLabel;
  }

  showFinish(title, xpReward) {
    this.el.finishTitle.textContent = title;
    this.el.finishXp.textContent = `+${xpReward} XP KAZANILDI`;
    this.el.finish.classList.remove('hidden');
  }

  drawMinimap(trackPoints, myPos, remoteCars, botCar, worldObstacles = []) {
    const ctx = this.mmCtx;
    const w = this.el.minimap.width;
    const h = this.el.minimap.height;
    ctx.clearRect(0, 0, w, h);

    // Pist boyutuna göre otomatik ölçekleme (uzun taranmış pistler asla taşmaz)
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of trackPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 10;
    const scale = Math.min((w - pad * 2) / Math.max(1, maxX - minX), (h - pad * 2) / Math.max(1, maxZ - minZ));
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const toX = (x) => w / 2 + (x - cx) * scale;
    const toY = (z) => h / 2 + (z - cz) * scale;

    ctx.strokeStyle = 'rgba(0, 245, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    trackPoints.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(toX(p.x), toY(p.z));
      else ctx.lineTo(toX(p.x), toY(p.z));
    });
    ctx.closePath();
    ctx.stroke();

    const dot = (x, z, color, r = 3.2) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(toX(x), toY(z), r, 0, Math.PI * 2);
      ctx.fill();
    };

    // Algılanan gerçek cisimleri radarda göster
    for (const obs of worldObstacles) dot(obs.x, obs.z, 'rgba(255, 42, 133, 0.55)', 2.4);
    for (const rc of remoteCars.values()) dot(rc.mesh.position.x, rc.mesh.position.z, '#ff2a85', 3.2);
    if (botCar) dot(botCar.mesh.position.x, botCar.mesh.position.z, '#ffe600', 3.2);
    if (myPos) dot(myPos.x, myPos.z, '#39ff14', 4);
  }
}
