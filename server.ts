import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  addPlayerToRoom,
  applyServerWeaponHit,
  applyServerZombieHit,
  clampWorldPos,
  createRoom,
  processRoomRespawns,
  sanitizePlayerName,
  sanitizeRoomId,
  sanitizeWeapon,
  spawnSharedZombieWave,
} from './src/multiplayer/roomLogic.ts';
import type {
  NetworkPlayerState,
  NetworkRoomState,
  Vec3,
} from './src/multiplayer/roomLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_M4_DIR = path.resolve(__dirname, 'public/models/m4');
const PUBLIC_M4_PATH = path.join(PUBLIC_M4_DIR, 'M4.fbx');
const DIST_DIR = path.resolve(__dirname, 'dist');
const DIST_M4_DIR = path.join(DIST_DIR, 'models/m4');
const DIST_M4_PATH = path.join(DIST_M4_DIR, 'M4.fbx');

interface ClientMeta {
  playerId: string;
  roomId: string | null;
}

function isValidFbxBuffer(buf: Buffer): boolean {
  if (!buf || buf.length < 128) return false;
  const header = buf.subarray(0, 64).toString('utf8');
  return header.includes('Kaydara FBX Binary') || header.includes('; FBX');
}

function safeVec3(v: unknown, fallback: Vec3): Vec3 {
  if (!v || typeof v !== 'object') return fallback;
  const obj = v as Partial<Vec3>;
  return {
    x: typeof obj.x === 'number' && Number.isFinite(obj.x) ? Math.max(-60, Math.min(60, obj.x)) : fallback.x,
    y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.max(-10, Math.min(30, obj.y)) : fallback.y,
    z: typeof obj.z === 'number' && Number.isFinite(obj.z) ? Math.max(-60, Math.min(60, obj.z)) : fallback.z,
  };
}

function toPublicPlayer(p: NetworkPlayerState) {
  return {
    id: p.id,
    name: p.name,
    weapon: p.weapon,
    hp: p.hp,
    maxHp: p.maxHp,
    pos: p.pos,
    yaw: p.yaw,
    pitch: p.pitch,
    isAiming: p.isAiming,
    kills: p.kills,
    deaths: p.deaths,
    alive: p.alive,
    colorHex: p.colorHex,
  };
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  const rooms = new Map<string, NetworkRoomState>();
  const socketsByPlayer = new Map<string, WebSocket>();
  const metaBySocket = new WeakMap<WebSocket, ClientMeta>();

  const sendJson = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastRoom = (roomId: string, payload: unknown, excludePlayerId?: string) => {
    const room = rooms.get(roomId);
    if (!room) return;
    const msg = JSON.stringify(payload);
    for (const pid of Object.keys(room.players)) {
      if (excludePlayerId && pid === excludePlayerId) continue;
      const peerWs = socketsByPlayer.get(pid);
      if (peerWs && peerWs.readyState === WebSocket.OPEN) {
        peerWs.send(msg);
      }
    }
  };

  const leaveCurrentRoom = (ws: WebSocket) => {
    const meta = metaBySocket.get(ws);
    if (!meta || !meta.roomId) return;
    const room = rooms.get(meta.roomId);
    if (room && room.players[meta.playerId]) {
      delete room.players[meta.playerId];
      broadcastRoom(meta.roomId, {
        type: 'player:left',
        playerId: meta.playerId,
      });
      if (Object.keys(room.players).length === 0) {
        rooms.delete(meta.roomId);
      }
    }
    meta.roomId = null;
  };

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      roomId: r.roomId,
      playerCount: Object.keys(r.players).length,
    }));
    res.json({ rooms: list });
  });

  app.get('/api/m4-fbx/status', (_req, res) => {
    try {
      if (fs.existsSync(PUBLIC_M4_PATH)) {
        const stat = fs.statSync(PUBLIC_M4_PATH);
        res.json({ exists: stat.size > 128, bytes: stat.size, url: '/models/m4/M4.fbx' });
        return;
      }
    } catch {
      // ignore fs error
    }
    res.json({ exists: false, bytes: 0, url: null });
  });

  app.post(
    '/api/m4-fbx',
    express.raw({ type: 'application/octet-stream', limit: '80mb' }),
    (req, res) => {
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || !isValidFbxBuffer(body)) {
        res.status(400).json({ ok: false, error: 'Invalid FBX binary or ASCII header' });
        return;
      }

      try {
        fs.mkdirSync(PUBLIC_M4_DIR, { recursive: true });
        fs.writeFileSync(PUBLIC_M4_PATH, body);
        if (fs.existsSync(DIST_DIR)) {
          fs.mkdirSync(DIST_M4_DIR, { recursive: true });
          fs.writeFileSync(DIST_M4_PATH, body);
        }
        res.json({ ok: true, bytes: body.length, url: '/models/m4/M4.fbx' });
      } catch (err) {
        console.error('Failed to save M4.fbx:', err);
        res.status(500).json({ ok: false, error: 'Disk write failed' });
      }
    },
  );

  // Authoritative WebSocket Server mounted on /ws
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    const playerId = crypto.randomUUID().slice(0, 8);
    metaBySocket.set(ws, { playerId, roomId: null });
    socketsByPlayer.set(playerId, ws);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const meta = metaBySocket.get(ws);
      if (!meta) return;
      const nowMs = Date.now();

      if (msg.type === 'room:join') {
        const nextRoomId = sanitizeRoomId(String(msg.roomId ?? 'NOOR1'));
        if (meta.roomId && meta.roomId !== nextRoomId) {
          leaveCurrentRoom(ws);
        }
        let room = rooms.get(nextRoomId);
        if (!room) {
          room = createRoom(nextRoomId, nowMs);
          rooms.set(nextRoomId, room);
        }
        const player = addPlayerToRoom(
          room,
          meta.playerId,
          sanitizePlayerName(String(msg.name ?? '')),
          sanitizeWeapon(String(msg.weapon ?? 'M4')),
          nowMs,
        );
        if (!player) {
          sendJson(ws, {
            type: 'room:full',
            roomId: nextRoomId,
            maxPlayers: 4,
          });
          return;
        }
        meta.roomId = nextRoomId;

        sendJson(ws, {
          type: 'room:joined',
          playerId: meta.playerId,
          roomId: nextRoomId,
          wave: room.wave,
          anchorLabel: room.anchorLabel,
          zombies: Object.values(room.zombies),
          players: Object.values(room.players).map(toPublicPlayer),
        });

        broadcastRoom(
          nextRoomId,
          {
            type: 'player:joined',
            player: toPublicPlayer(player),
          },
          meta.playerId,
        );
        return;
      }

      if (!meta.roomId) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const me = room.players[meta.playerId];
      if (!me) return;

      if (msg.type === 'ar:anchor') {
        const label = String(msg.label ?? 'CENTER').trim().slice(0, 24) || 'CENTER';
        room.anchorLabel = label;
        broadcastRoom(meta.roomId, {
          type: 'ar:anchor_updated',
          anchorLabel: room.anchorLabel,
          setBy: me.name,
        });
        return;
      }

      if (msg.type === 'zombie:hit') {
        const zombieId = typeof msg.zombieId === 'string' ? msg.zombieId : '';
        const weapon = sanitizeWeapon(String(msg.weapon ?? me.weapon));
        const res = applyServerZombieHit(room, zombieId, weapon, Boolean(msg.isCrit));
        if (res.applied) {
          broadcastRoom(meta.roomId, {
            type: 'zombie:damaged',
            zombieId,
            attackerId: me.id,
            damage: res.damage,
            hp: res.hp,
            eliminated: res.eliminated,
          });
          if (res.waveCleared) {
            room.wave += 1;
            room.zombies = spawnSharedZombieWave(room.wave);
            broadcastRoom(meta.roomId, {
              type: 'wave:spawned',
              wave: room.wave,
              zombies: Object.values(room.zombies),
            });
          }
        }
        return;
      }

      if (msg.type === 'player:update') {
        me.pos = clampWorldPos(msg.pos as Partial<Vec3> | undefined, me.pos);
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) me.yaw = msg.yaw;
        if (typeof msg.pitch === 'number' && Number.isFinite(msg.pitch)) {
          me.pitch = Math.max(-1.2, Math.min(1.2, msg.pitch));
        }
        if (typeof msg.weapon === 'string') me.weapon = sanitizeWeapon(msg.weapon);
        if (typeof msg.isAiming === 'boolean') me.isAiming = msg.isAiming;

        broadcastRoom(
          meta.roomId,
          {
            type: 'player:moved',
            player: toPublicPlayer(me),
          },
          meta.playerId,
        );
        return;
      }

      if (msg.type === 'player:fire') {
        if (!me.alive) return;
        const weapon = sanitizeWeapon(String(msg.weapon ?? me.weapon));
        me.weapon = weapon;
        const origin = safeVec3(msg.origin, me.pos);
        const endPoint = safeVec3(msg.endPoint, me.pos);
        const laserMode =
          msg.laserMode === 'red' || msg.laserMode === 'cyan' ? msg.laserMode : 'blue';

        broadcastRoom(
          meta.roomId,
          {
            type: 'vfx:fire',
            shooterId: me.id,
            weapon,
            origin,
            endPoint,
            laserMode,
          },
          me.id,
        );

        const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
        if (targetId && room.players[targetId]) {
          const hit = applyServerWeaponHit(
            room,
            me.id,
            targetId,
            weapon,
            Boolean(msg.isCrit),
            nowMs,
          );
          if (hit.applied) {
            const target = room.players[targetId];
            broadcastRoom(meta.roomId, {
              type: 'player:damaged',
              targetId: target.id,
              attackerId: me.id,
              attackerName: me.name,
              targetName: target.name,
              damage: hit.damage,
              hp: hit.targetHp,
              alive: target.alive,
              eliminated: hit.eliminated,
              attackerKills: me.kills,
              targetDeaths: target.deaths,
              isCrit: Boolean(msg.isCrit),
            });
          }
        }
        return;
      }

      if (msg.type === 'player:gadget') {
        if (!me.alive) return;
        const gType =
          msg.gadgetType === 'emp' || msg.gadgetType === 'cryo' ? msg.gadgetType : 'frag';
        broadcastRoom(
          meta.roomId,
          {
            type: 'vfx:gadget',
            throwerId: me.id,
            gadgetType: gType,
            pos: safeVec3(msg.pos, me.pos),
            vel: safeVec3(msg.vel, { x: 0, y: 2, z: -10 }),
          },
          me.id,
        );
        return;
      }

      if (msg.type === 'gadget:explode') {
        if (!me.alive) return;
        const gType =
          msg.gadgetType === 'emp' || msg.gadgetType === 'cryo' ? msg.gadgetType : 'frag';
        const blastPos = safeVec3(msg.pos, me.pos);
        const dmg = gType === 'frag' ? 95 : gType === 'emp' ? 65 : 55;

        for (const candidate of Object.values(room.players)) {
          if (candidate.id === me.id || !candidate.alive) continue;
          const dx = candidate.pos.x - blastPos.x;
          const dy = candidate.pos.y - blastPos.y;
          const dz = candidate.pos.z - blastPos.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist <= 9.5) {
            candidate.hp = Math.max(0, candidate.hp - dmg);
            let eliminated = false;
            if (candidate.hp === 0) {
              candidate.alive = false;
              candidate.deaths += 1;
              candidate.respawnAtMs = nowMs + 3000;
              me.kills += 1;
              eliminated = true;
            }
            broadcastRoom(meta.roomId, {
              type: 'player:damaged',
              targetId: candidate.id,
              attackerId: me.id,
              attackerName: me.name,
              targetName: candidate.name,
              damage: dmg,
              hp: candidate.hp,
              alive: candidate.alive,
              eliminated,
              attackerKills: me.kills,
              targetDeaths: candidate.deaths,
              isCrit: true,
            });
          }
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws);
      const meta = metaBySocket.get(ws);
      if (meta) {
        socketsByPlayer.delete(meta.playerId);
      }
    });
  });

  // Authoritative 250ms respawn heartbeat
  const respawnTimer = setInterval(() => {
    const nowMs = Date.now();
    for (const [roomId, room] of rooms.entries()) {
      const respawned = processRoomRespawns(room, nowMs);
      for (const p of respawned) {
        broadcastRoom(roomId, {
          type: 'player:respawned',
          player: toPublicPlayer(p),
        });
      }
    }
  }, 250);

  server.on('close', () => {
    clearInterval(respawnTimer);
  });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/ws')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  if (process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR)) {
    app.use('/models', express.static(path.resolve(__dirname, 'public/models')));
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(port, '0.0.0.0', () => {
    console.log(`NOOR WAR AR server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
