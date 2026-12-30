import { useCallback, useEffect, useRef, useState } from 'react';
import { LaserColorMode } from '../weapons/types';
import { RenderWeaponType } from '../three/weaponBuilder';
import { GadgetType } from '../weapons/arBattleLogic';
import { generateRoomCode, sanitizeRoomId, SharedZombieState, Vec3 } from './roomLogic';

export interface PublicNetworkPlayer {
  id: string;
  name: string;
  weapon: RenderWeaponType;
  hp: number;
  maxHp: number;
  pos: Vec3;
  yaw: number;
  pitch: number;
  isAiming: boolean;
  kills: number;
  deaths: number;
  alive: boolean;
  colorHex: string;
}

export type NetConnectionStatus = 'offline' | 'connecting' | 'connected';

export interface RemoteVfxFireEvent {
  shooterId: string;
  weapon: RenderWeaponType;
  origin: Vec3;
  endPoint: Vec3;
  laserMode: LaserColorMode;
}

export interface RemoteVfxGadgetEvent {
  throwerId: string;
  gadgetType: GadgetType;
  pos: Vec3;
  vel: Vec3;
}

export interface RemoteDamageEvent {
  targetId: string;
  attackerId: string;
  attackerName: string;
  targetName: string;
  damage: number;
  hp: number;
  alive: boolean;
  eliminated: boolean;
  attackerKills: number;
  targetDeaths: number;
  isCrit: boolean;
}

export interface MultiplayerCallbacks {
  onRemoteFire?: (ev: RemoteVfxFireEvent) => void;
  onRemoteGadget?: (ev: RemoteVfxGadgetEvent) => void;
  onPlayerDamaged?: (ev: RemoteDamageEvent) => void;
  onPlayerRespawned?: (player: PublicNetworkPlayer) => void;
  onRoomFull?: (maxPlayers: number) => void;
  onSharedWave?: (wave: number, zombies: SharedZombieState[]) => void;
  onZombieDamaged?: (ev: { zombieId: string; hp: number; eliminated: boolean }) => void;
  onAnchorUpdated?: (label: string, setBy: string) => void;
}

export function useMultiplayerRoom(
  initialWeapon: RenderWeaponType,
  callbacksRef: React.MutableRefObject<MultiplayerCallbacks>,
) {
  const [status, setStatus] = useState<NetConnectionStatus>('offline');
  const [roomId, setRoomId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const r = new URLSearchParams(window.location.search).get('room');
    return r ? sanitizeRoomId(r) : null;
  });
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [callsign, setCallsign] = useState<string>(() => {
    if (typeof window === 'undefined') return 'NoorRanger';
    return localStorage.getItem('NOOR_WAR_CALLSIGN') || `Noor-${Math.floor(10 + Math.random() * 89)}`;
  });
  const [players, setPlayers] = useState<Record<string, PublicNetworkPlayer>>({});
  const [roomError, setRoomError] = useState<string | null>(null);
  const [anchorLabel, setAnchorLabel] = useState<string>('CENTER');

  const wsRef = useRef<WebSocket | null>(null);
  const desiredRoomRef = useRef<string | null>(roomId);
  const callsignRef = useRef<string>(callsign);
  const weaponRef = useRef<RenderWeaponType>(initialWeapon);
  const reconnectTimerRef = useRef<number>(0);
  const manualDisconnectRef = useRef(false);

  weaponRef.current = initialWeapon;
  callsignRef.current = callsign;

  useEffect(() => {
    try {
      localStorage.setItem('NOOR_WAR_CALLSIGN', callsign);
    } catch {
      // ignore
    }
  }, [callsign]);

  const sendRaw = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const connectToRoom = useCallback(
    (targetRoom: string, playerName?: string) => {
      const cleanRoom = sanitizeRoomId(targetRoom);
      const nextName = (playerName ?? callsignRef.current).trim() || 'NoorRanger';
      if (playerName) setCallsign(nextName);
      desiredRoomRef.current = cleanRoom;
      setRoomId(cleanRoom);
      manualDisconnectRef.current = false;
      window.clearTimeout(reconnectTimerRef.current);

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('room', cleanRoom);
        window.history.replaceState({}, '', url.toString());
      }

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'room:join',
            roomId: cleanRoom,
            name: nextName,
            weapon: weaponRef.current,
          }),
        );
        return;
      }

      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      setStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: desiredRoomRef.current || cleanRoom,
            name: callsignRef.current,
            weapon: weaponRef.current,
          }),
        );
      };

      ws.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (msg.type === 'room:full') {
          setStatus('offline');
          setRoomError(`ROOM_FULL:${Number(msg.maxPlayers) || 4}`);
          callbacksRef.current.onRoomFull?.(Number(msg.maxPlayers) || 4);
          return;
        }

        if (msg.type === 'room:joined') {
          setStatus('connected');
          setRoomError(null);
          setMyPlayerId(String(msg.playerId));
          setRoomId(String(msg.roomId));
          if (typeof msg.anchorLabel === 'string') setAnchorLabel(msg.anchorLabel);
          const list = Array.isArray(msg.players) ? (msg.players as PublicNetworkPlayer[]) : [];
          const nextMap: Record<string, PublicNetworkPlayer> = {};
          list.forEach((p) => {
            nextMap[p.id] = p;
          });
          setPlayers(nextMap);
          if (Array.isArray(msg.zombies)) {
            callbacksRef.current.onSharedWave?.(Number(msg.wave) || 1, msg.zombies as SharedZombieState[]);
          }
          return;
        }

        if (msg.type === 'ar:anchor_updated') {
          const lbl = String(msg.anchorLabel || 'CENTER');
          setAnchorLabel(lbl);
          callbacksRef.current.onAnchorUpdated?.(lbl, String(msg.setBy || ''));
          return;
        }

        if (msg.type === 'zombie:damaged') {
          callbacksRef.current.onZombieDamaged?.({
            zombieId: String(msg.zombieId || ''),
            hp: Number(msg.hp) || 0,
            eliminated: Boolean(msg.eliminated),
          });
          return;
        }

        if (msg.type === 'wave:spawned') {
          if (Array.isArray(msg.zombies)) {
            callbacksRef.current.onSharedWave?.(Number(msg.wave) || 1, msg.zombies as SharedZombieState[]);
          }
          return;
        }

        if (msg.type === 'player:joined') {
          const p = msg.player as PublicNetworkPlayer;
          if (!p?.id) return;
          setPlayers((prev) => ({ ...prev, [p.id]: p }));
          return;
        }

        if (msg.type === 'player:moved') {
          const p = msg.player as PublicNetworkPlayer;
          if (!p?.id) return;
          setPlayers((prev) => ({ ...prev, [p.id]: p }));
          return;
        }

        if (msg.type === 'player:left') {
          const leftId = String(msg.playerId || '');
          setPlayers((prev) => {
            if (!prev[leftId]) return prev;
            const copy = { ...prev };
            delete copy[leftId];
            return copy;
          });
          return;
        }

        if (msg.type === 'vfx:fire') {
          callbacksRef.current.onRemoteFire?.(msg as unknown as RemoteVfxFireEvent);
          return;
        }

        if (msg.type === 'vfx:gadget') {
          callbacksRef.current.onRemoteGadget?.(msg as unknown as RemoteVfxGadgetEvent);
          return;
        }

        if (msg.type === 'player:damaged') {
          const ev = msg as unknown as RemoteDamageEvent;
          setPlayers((prev) => {
            const copy = { ...prev };
            if (copy[ev.targetId]) {
              copy[ev.targetId] = {
                ...copy[ev.targetId],
                hp: ev.hp,
                alive: ev.alive,
                deaths: ev.targetDeaths,
              };
            }
            if (copy[ev.attackerId]) {
              copy[ev.attackerId] = {
                ...copy[ev.attackerId],
                kills: ev.attackerKills,
              };
            }
            return copy;
          });
          callbacksRef.current.onPlayerDamaged?.(ev);
          return;
        }

        if (msg.type === 'player:respawned') {
          const p = msg.player as PublicNetworkPlayer;
          if (!p?.id) return;
          setPlayers((prev) => ({ ...prev, [p.id]: p }));
          callbacksRef.current.onPlayerRespawned?.(p);
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setStatus('offline');
        if (!manualDisconnectRef.current && desiredRoomRef.current) {
          reconnectTimerRef.current = window.setTimeout(() => {
            if (desiredRoomRef.current) {
              connectToRoom(desiredRoomRef.current);
            }
          }, 1800);
        }
      };
    },
    [callbacksRef],
  );

  const leaveRoom = useCallback(() => {
    manualDisconnectRef.current = true;
    desiredRoomRef.current = null;
    window.clearTimeout(reconnectTimerRef.current);
    wsRef.current?.close();
    wsRef.current = null;
    setStatus('offline');
    setRoomId(null);
    setMyPlayerId(null);
    setPlayers({});
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const createNewRoom = useCallback(
    (playerName?: string) => {
      connectToRoom(generateRoomCode(), playerName);
    },
    [connectToRoom],
  );

  // Auto-join room on mount if ?room=CODE is present in URL
  useEffect(() => {
    if (desiredRoomRef.current) {
      connectToRoom(desiredRoomRef.current);
    }
    return () => {
      manualDisconnectRef.current = true;
      window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [connectToRoom]);

  return {
    status,
    roomId,
    myPlayerId,
    callsign,
    setCallsign,
    players,
    roomError,
    anchorLabel,
    connectToRoom,
    createNewRoom,
    leaveRoom,
    sendAnchorLabel: (label: string) => sendRaw({ type: 'ar:anchor', label }),
    sendZombieHit: (payload: { zombieId: string; weapon: RenderWeaponType; isCrit?: boolean }) =>
      sendRaw({ type: 'zombie:hit', ...payload }),
    sendPlayerUpdate: (payload: {
      pos: Vec3;
      yaw: number;
      pitch: number;
      weapon: RenderWeaponType;
      isAiming: boolean;
    }) => sendRaw({ type: 'player:update', ...payload }),
    sendPlayerFire: (payload: {
      weapon: RenderWeaponType;
      origin: Vec3;
      endPoint: Vec3;
      laserMode: LaserColorMode;
      targetPlayerId?: string;
      isCrit?: boolean;
    }) => sendRaw({ type: 'player:fire', ...payload }),
    sendPlayerGadget: (payload: { gadgetType: GadgetType; pos: Vec3; vel: Vec3 }) =>
      sendRaw({ type: 'player:gadget', ...payload }),
    sendGadgetExplode: (payload: { gadgetType: GadgetType; pos: Vec3 }) =>
      sendRaw({ type: 'gadget:explode', ...payload }),
  };
}
