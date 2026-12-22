const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

// Minimal RFC 6455 WebSocket helpers (sıfır bağımlılık)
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
      if (cursor + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let payload = buffer.subarray(cursor + maskLen, cursor + maskLen + payloadLen);
    if (masked) {
      const mask = buffer.subarray(cursor, cursor + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ mask[i % 4];
      }
      payload = unmasked;
    }

    offset = cursor + maskLen + payloadLen;

    if (opcode === 0x8) return { remaining: Buffer.alloc(0), closed: true };
    if (opcode === 0x1) onMessage(payload.toString('utf8'));
  }
  return { remaining: buffer.subarray(offset), closed: false };
}

// Oda ve oyuncu yönetimi
const rooms = new Map(); // roomCode -> Map<clientId, { socket, color, name }>
const COLORS = ['#00f5ff', '#ff2a85', '#ffe600', '#39ff14'];
let nextClientId = 1;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function sendJSON(socket, obj) {
  if (!socket.destroyed) {
    socket.write(encodeFrame(JSON.stringify(obj)));
  }
}

function broadcastRoom(roomCode, obj, excludeId = null) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const frame = encodeFrame(JSON.stringify(obj));
  for (const [id, client] of room.entries()) {
    if (id !== excludeId && !client.socket.destroyed) {
      client.socket.write(frame);
    }
  }
}

const server = http.createServer((req, res) => {
  const cleanUrl = req.url.split('?')[0];
  let filePath = path.join(PUBLIC_DIR, cleanUrl === '/' ? 'index.html' : cleanUrl);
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
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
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

  socket.on('data', (chunk) => {
    leftover = Buffer.concat([leftover, chunk]);
    const res = decodeFrames(leftover, (text) => {
      let msg;
      try { msg = JSON.parse(text); } catch { return; }

      if (msg.type === 'create_room' || msg.type === 'join_room') {
        let code = msg.type === 'create_room'
          ? generateRoomCode()
          : String(msg.roomCode || '').trim().toUpperCase();

        if (msg.type === 'create_room') {
          rooms.set(code, new Map());
        } else if (!rooms.has(code)) {
          return sendJSON(socket, { type: 'error', message: 'Oda bulunamadı!' });
        }

        const room = rooms.get(code);
        if (room.size >= 4) {
          return sendJSON(socket, { type: 'error', message: 'Oda dolu (Maks 4 kişi)!' });
        }

        currentRoom = code;
        const color = COLORS[room.size % COLORS.length];
        const spawnIndex = room.size;
        room.set(clientId, { socket, color, spawnIndex });

        const existingPlayers = [];
        for (const [id, c] of room.entries()) {
          if (id !== clientId) existingPlayers.push({ id, color: c.color, spawnIndex: c.spawnIndex });
        }

        sendJSON(socket, {
          type: 'joined',
          clientId,
          roomCode: code,
          color,
          spawnIndex,
          players: existingPlayers
        });

        broadcastRoom(code, {
          type: 'player_joined',
          id: clientId,
          color,
          spawnIndex
        }, clientId);
      } else if (currentRoom && (msg.type === 'state' || msg.type === 'rocket' || msg.type === 'hit' || msg.type === 'win' || msg.type === 'obstacle')) {
        msg.id = clientId;
        broadcastRoom(currentRoom, msg, clientId);
      }
    });

    leftover = res.remaining;
    if (res.closed) socket.destroy();
  });

  const cleanup = () => {
    if (currentRoom && rooms.has(currentRoom)) {
      const room = rooms.get(currentRoom);
      room.delete(clientId);
      broadcastRoom(currentRoom, { type: 'player_left', id: clientId });
      if (room.size === 0) rooms.delete(currentRoom);
    }
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Micro-Drift WebAR sunucusu çalışıyor: http://localhost:${PORT}`);
});
