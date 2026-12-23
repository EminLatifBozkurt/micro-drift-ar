const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// --- Güvenlik & DoS Koruma Limitleri ---
const MAX_PAYLOAD_BYTES = 2048;     // Paket başına maks 2 KB
const MAX_BUFFER_BYTES = 8192;      // Soket tamponu maks 8 KB
const MAX_ROOMS = 200;              // Maks aktif oda
const MAX_PLAYERS_PER_ROOM = 4;
const MAX_OBSTACLES_PER_ROOM = 24;
const MAX_MSGS_PER_SEC = 40;        // Rate limit
const MIN_RACE_DURATION_MS = 12000; // Sahte anlık kazanma (win) koruması
const IDLE_TIMEOUT_MS = 15000;      // Kopan (hayalet) oyuncu temizliği

const VALID_CARS = new Set(['drift', 'buggy', 'f1']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function sanitizeColor(val, fallback) {
  return (typeof val === 'string' && HEX_COLOR_RE.test(val)) ? val : fallback;
}

function clampNum(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function encodeFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeFrames(buffer, onMessage) {
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const opcode = buffer[offset] & 0x0f;
    const masked = (buffer[offset + 1] & 0x80) !== 0;
    let payloadLen = buffer[offset + 1] & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      return { remaining: Buffer.alloc(0), closed: true }; // Aşırı büyük paket reddi
    }

    if (payloadLen > MAX_PAYLOAD_BYTES) {
      return { remaining: Buffer.alloc(0), closed: true };
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let payload = buffer.subarray(cursor + maskLen, cursor + maskLen + payloadLen);
    if (masked) {
      const mask = buffer.subarray(cursor, cursor + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ mask[i % 4];
      payload = unmasked;
    }

    offset = cursor + maskLen + payloadLen;
    if (opcode === 0x8) return { remaining: Buffer.alloc(0), closed: true };
    if (opcode === 0x1) onMessage(payload.toString('utf8'));
  }
  return { remaining: buffer.subarray(offset), closed: false };
}

const rooms = new Map(); // roomCode -> { clients: Map, obstacles: number }
const COLORS = ['#00f5ff', '#ff2a85', '#ffe600', '#39ff14'];
let nextClientId = 1;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function sendJSON(socket, obj) {
  if (!socket.destroyed) socket.write(encodeFrame(JSON.stringify(obj)));
}

function broadcastRoom(roomCode, obj, excludeId = null) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const frame = encodeFrame(JSON.stringify(obj));
  for (const [id, client] of room.clients.entries()) {
    if (id !== excludeId && !client.socket.destroyed) client.socket.write(frame);
  }
}

// Hayalet (kopmuş) oyuncuları periyodik temizle
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    for (const [id, client] of room.clients.entries()) {
      if (now - client.lastSeen > IDLE_TIMEOUT_MS) {
        client.socket.destroy();
        room.clients.delete(id);
        broadcastRoom(code, { type: 'player_left', id });
      }
    }
    if (room.clients.size === 0) rooms.delete(code);
  }
}, 5000);

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];
  const filePath = path.join(PUBLIC_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY'
    });
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) return socket.destroy();

  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const clientId = `P${nextClientId++}`;
  let currentRoom = null;
  let leftover = Buffer.alloc(0);
  let msgWindowStart = Date.now();
  let msgCount = 0;
  let lastRocketAt = 0;
  let lastObsAt = 0;
  let joinedAt = 0;

  socket.on('data', (chunk) => {
    if (leftover.length + chunk.length > MAX_BUFFER_BYTES) return socket.destroy();
    leftover = Buffer.concat([leftover, chunk]);

    const res = decodeFrames(leftover, (text) => {
      const now = Date.now();
      if (now - msgWindowStart > 1000) {
        msgWindowStart = now;
        msgCount = 0;
      }
      if (++msgCount > MAX_MSGS_PER_SEC) return; // Rate limit aşımı

      let msg;
      try { msg = JSON.parse(text); } catch { return; }

      if (currentRoom && rooms.has(currentRoom)) {
        const c = rooms.get(currentRoom).clients.get(clientId);
        if (c) c.lastSeen = now;
      }

      if (msg.type === 'ping') {
        return sendJSON(socket, { type: 'pong', t: msg.t });
      }

      if (msg.type === 'create_room' || msg.type === 'join_room') {
        if (currentRoom) return;
        let code = msg.type === 'create_room'
          ? generateRoomCode()
          : String(msg.roomCode || '').trim().toUpperCase().slice(0, 4);

        if (msg.type === 'create_room') {
          if (rooms.size >= MAX_ROOMS) return sendJSON(socket, { type: 'error', message: 'Sunucu dolu, birazdan tekrar dene!' });
          rooms.set(code, { clients: new Map(), obstacles: 0 });
        } else if (!rooms.has(code)) {
          return sendJSON(socket, { type: 'error', message: 'Oda bulunamadı!' });
        }

        const room = rooms.get(code);
        if (room.clients.size >= MAX_PLAYERS_PER_ROOM) {
          return sendJSON(socket, { type: 'error', message: 'Oda dolu (Maks 4 kişi)!' });
        }

        currentRoom = code;
        joinedAt = now;
        const color = sanitizeColor(msg.bodyColor, COLORS[room.clients.size % COLORS.length]);
        const rimColor = sanitizeColor(msg.rimColor, '#ffffff');
        const carType = VALID_CARS.has(msg.carType) ? msg.carType : 'drift';
        const spawnIndex = room.clients.size;
        room.clients.set(clientId, { socket, color, rimColor, carType, spawnIndex, lastSeen: now });

        const existingPlayers = [];
        for (const [id, c] of room.clients.entries()) {
          if (id !== clientId) {
            existingPlayers.push({ id, color: c.color, bodyColor: c.color, rimColor: c.rimColor, carType: c.carType, spawnIndex: c.spawnIndex });
          }
        }

        sendJSON(socket, { type: 'joined', clientId, roomCode: code, color, spawnIndex, players: existingPlayers });
        broadcastRoom(code, { type: 'player_joined', id: clientId, color, bodyColor: color, rimColor, carType, spawnIndex }, clientId);
      } else if (currentRoom && rooms.has(currentRoom)) {
        const room = rooms.get(currentRoom);

        if (msg.type === 'state') {
          broadcastRoom(currentRoom, {
            type: 'state', id: clientId,
            x: clampNum(msg.x, -12, 12),
            y: clampNum(msg.y, 0, 10),
            z: clampNum(msg.z, -10, 10),
            rot: clampNum(msg.rot, -100, 100),
            p: clampNum(msg.p, 0, 10)
          }, clientId);
        } else if (msg.type === 'rocket' && now - lastRocketAt >= 600) {
          lastRocketAt = now;
          broadcastRoom(currentRoom, {
            type: 'rocket', id: clientId,
            x: clampNum(msg.x, -12, 12),
            z: clampNum(msg.z, -10, 10),
            rot: clampNum(msg.rot, -100, 100),
            color: sanitizeColor(msg.color, '#ff5500')
          }, clientId);
        } else if (msg.type === 'obstacle' && now - lastObsAt >= 1800 && room.obstacles < MAX_OBSTACLES_PER_ROOM) {
          lastObsAt = now;
          room.obstacles++;
          broadcastRoom(currentRoom, {
            type: 'obstacle', id: clientId,
            x: clampNum(msg.x, -12, 12),
            z: clampNum(msg.z, -10, 10)
          }, clientId);
        } else if (msg.type === 'hit' && typeof msg.targetId === 'string' && room.clients.has(msg.targetId)) {
          broadcastRoom(currentRoom, { type: 'hit', id: clientId, targetId: msg.targetId }, clientId);
        } else if (msg.type === 'win' && now - joinedAt >= MIN_RACE_DURATION_MS) {
          broadcastRoom(currentRoom, { type: 'win', id: clientId }, clientId);
        }
      }
    });

    leftover = res.remaining;
    if (res.closed) socket.destroy();
  });

  const cleanup = () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const room = rooms.get(currentRoom);
      room.clients.delete(clientId);
      broadcastRoom(currentRoom, { type: 'player_left', id: clientId });
      if (room.clients.size === 0) rooms.delete(currentRoom);
    }
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Micro-Drift WebAR (Hardened) sunucusu çalışıyor: http://localhost:${PORT}`);
});
