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

  drawMinimap(trackPoints, myPos, remoteCars, botCar) {
    const ctx = this.mmCtx;
    ctx.clearRect(0, 0, 120, 100);
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    trackPoints.forEach((p, idx) => {
      const mx = 60 + p.x * 4.6;
      const my = 50 + p.z * 4.6;
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.stroke();

    const dot = (x, z, color, r = 3.5) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(60 + x * 4.6, 50 + z * 4.6, r, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const rc of remoteCars.values()) dot(rc.mesh.position.x, rc.mesh.position.z, '#ff2a85', 3);
    if (botCar) dot(botCar.mesh.position.x, botCar.mesh.position.z, '#ffe600', 3);
    if (myPos) dot(myPos.x, myPos.z, '#39ff14', 4);
  }
}
