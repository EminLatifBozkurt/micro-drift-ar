// WebSocket Çok Oyunculu İstemci (APK & Tarayıcı uyumlu)

export class NetworkClient {
  constructor(handlers) {
    this.ws = null;
    this.handlers = handlers;
  }

  connect(mode, roomCode, customServer, meta) {
    this.disconnect();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = customServer
      ? (customServer.startsWith('ws') ? customServer : `${proto}://${customServer}`)
      : `${proto}://${location.host}`;

    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.send({
        type: mode === 'create' ? 'create_room' : 'join_room',
        roomCode,
        carType: meta.carType,
        bodyColor: meta.bodyColor,
        rimColor: meta.rimColor
      });
      this.pingInterval = setInterval(() => {
        this.send({ type: 'ping', t: Date.now() });
      }, 3000);
    };

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'pong' && typeof msg.t === 'number') {
          if (this.handlers.onPing) this.handlers.onPing(Math.max(1, Date.now() - msg.t));
          return;
        }
        this.handlers.onMessage(msg);
      } catch { /* ignore malformed */ }
    };

    this.ws.onerror = () => this.handlers.onError('Sunucuya bağlanılamadı!');
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  disconnect() {
    if (this.pingInterval) { clearInterval(this.pingInterval); this.pingInterval = null; }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
