import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Pause,
  RotateCw,
  Flashlight,
  Camera,
  Compass,
  X,
  Bomb,
  Zap,
  Snowflake,
  Users,
  Copy,
  Check,
  ShieldAlert,
  ScanLine,
  Crosshair,
  Anchor,
} from 'lucide-react';
import {
  Language,
  LaserColorMode,
  TargetState,
  WeaponSkin,
  WeaponType,
} from '../weapons/types';
import { WEAPONS, WEAPON_ORDER } from '../weapons/weaponDatabase';
import {
  applyLaserDamage,
  attemptFire,
  createWeaponState,
  startReload,
  stepWeaponCooldown,
} from '../weapons/weaponLogic';
import {
  applyPlayerDamage,
  collectMagazinePickup,
  consumeGadget,
  createInitialGadgets,
  formatMatchTimer,
  GadgetStocks,
  GadgetType,
  MAX_PLAYER_HP,
  projectToRadar,
  RadarBlip,
  SIDEARM_PISTOL_CONFIG,
} from '../weapons/arBattleLogic';
import { DICT } from '../weapons/i18n';
import { weaponAudio } from '../audio/weaponAudio';
import { createProceduralTextureSet } from '../three/proceduralTextures';
import {
  createM4TextureBundle,
  LoadedM4FbxResult,
  loadPublicM4Fbx,
  parseM4FbxArrayBuffer,
} from '../three/m4Assets';
import { buildWeaponAssembly, RenderWeaponType, WeaponAssembly } from '../three/weaponBuilder';
import { LaserVfxPool } from '../three/laserVfx';
import { applyStudioEnvironment, createStudioRenderer, scheduleAfterDraw } from '../three/softwareGl';
import {
  MultiplayerCallbacks,
  PublicNetworkPlayer,
  useMultiplayerRoom,
} from '../multiplayer/useMultiplayerRoom';

interface FloatingDamagePopup {
  id: number;
  value: number;
  xPct: number;
  yPct: number;
  isCrit: boolean;
  alpha: number;
}

export interface RemoteHudTag {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  weapon: RenderWeaponType;
  xPct: number;
  yPct: number;
  colorHex: string;
  alive: boolean;
}

export interface RangeHudSnapshot {
  ammo: number;
  maxAmmo: number;
  reserve: number;
  heat: number;
  isReloading: boolean;
  isOverheated: boolean;
  playerHp: number;
  score: number;
  hits: number;
  eliminations: number;
  wave: number;
  elapsedSec: number;
  hitmarkerActive: boolean;
  hitShield: boolean;
  damageFlash: number;
  isAiming: boolean;
  usingSidearm: boolean;
  swapFlash: boolean;
  bannerText: string | null;
  gadgets: GadgetStocks;
  radarBlips: Array<RadarBlip & { kind: 'enemy' | 'pickup' | 'player' }>;
  damagePopups: FloatingDamagePopup[];
  remoteTags: RemoteHudTag[];
}

interface ArRangeViewportProps {
  lang: Language;
  activeWeapon: WeaponType;
  skin: WeaponSkin;
  laserMode: LaserColorMode;
  unlockedWeapons: WeaponType[];
  customM4FbxBuffer?: ArrayBuffer | null;
  openMultiplayerOnMount?: boolean;
  onSwitchWeapon: (w: WeaponType) => void;
  onCombatProgress: (xpGain: number, hits: number, eliminations: number) => void;
  onExitRange: () => void;
}

type EnemyArchetype = 'zombie' | 'runner' | 'brute' | 'boss';
type ArBootStage = 'permission' | 'scanning' | 'ready' | 'playing' | 'blocked';

interface EnemyEntity {
  archetype: EnemyArchetype;
  state: TargetState;
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.MeshBasicMaterial;
  hitbox: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
  speed: number;
  radius: number;
  hitFlash: number;
  attackWindup: number;
  attackCooldown: number;
  stunTimer: number;
  koTimer: number;
}

interface MagPickupEntity {
  group: THREE.Group;
  hitbox: THREE.Mesh;
  active: boolean;
  respawnAt: number;
  basePos: THREE.Vector3;
}

interface ThrownGrenade {
  type: GadgetType;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  isRemote?: boolean;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

interface EnemyBolt {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

interface FloatingWorldDmg {
  id: number;
  value: number;
  worldPos: THREE.Vector3;
  age: number;
  isCrit: boolean;
}

function getBattleWeaponCfg(w: RenderWeaponType) {
  return w === 'Pistol' ? SIDEARM_PISTOL_CONFIG : WEAPONS[w];
}

export function ArRangeViewport({
  lang,
  activeWeapon,
  skin,
  laserMode,
  unlockedWeapons,
  customM4FbxBuffer = null,
  openMultiplayerOnMount = false,
  onSwitchWeapon,
  onCombatProgress,
  onExitRange,
}: ArRangeViewportProps) {
  const t = DICT[lang];
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const joystickKnobRef = useRef<HTMLDivElement | null>(null);

  const [arStage, setArStage] = useState<ArBootStage>('permission');
  const [arBlockedReason, setArBlockedReason] = useState<string>('');
  const [scanProgress, setScanProgress] = useState(0);
  const [webxrArSupported, setWebxrArSupported] = useState(false);
  const [arOriginCalibrated, setArOriginCalibrated] = useState(false);
  const [cameraRetryNonce, setCameraRetryNonce] = useState(0);
  const [gameState, setGameState] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [arCameraLive, setArCameraLive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [gyroEnabled, setGyroEnabled] = useState(true);
  const [usingSidearm, setUsingSidearm] = useState(false);
  const [roomModalOpen, setRoomModalOpen] = useState(openMultiplayerOnMount);
  const [roomInput, setRoomInput] = useState('NOOR1');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [activeRooms, setActiveRooms] = useState<Array<{ roomId: string; playerCount: number }>>([]);

  useEffect(() => {
    if (!roomModalOpen) return;
    let alive = true;
    const loadRooms = () => {
      fetch('/api/rooms')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { rooms?: Array<{ roomId: string; playerCount: number }> } | null) => {
          if (alive && Array.isArray(data?.rooms)) {
            setActiveRooms(data.rooms);
          }
        })
        .catch(() => {});
    };
    loadRooms();
    const timer = window.setInterval(loadRooms, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [roomModalOpen]);

  const currentRenderWeapon: RenderWeaponType = usingSidearm ? 'Pistol' : activeWeapon;
  const mpCallbacksRef = useRef<MultiplayerCallbacks>({});
  const net = useMultiplayerRoom(currentRenderWeapon, mpCallbacksRef);
  const netRef = useRef(net);
  netRef.current = net;

  const initialCfg = WEAPONS[activeWeapon];
  const [hud, setHud] = useState<RangeHudSnapshot>(() => ({
    ammo: initialCfg.magazineSize,
    maxAmmo: initialCfg.magazineSize,
    reserve: initialCfg.magazineSize * 4,
    heat: 0,
    isReloading: false,
    isOverheated: false,
    playerHp: MAX_PLAYER_HP,
    score: 0,
    hits: 0,
    eliminations: 0,
    wave: 1,
    elapsedSec: 0,
    hitmarkerActive: false,
    hitShield: false,
    damageFlash: 0,
    isAiming: false,
    usingSidearm: false,
    swapFlash: false,
    bannerText: null,
    gadgets: createInitialGadgets(),
    radarBlips: [],
    damagePopups: [],
    remoteTags: [],
  }));

  const propsRef = useRef({
    activeWeapon,
    renderWeapon: currentRenderWeapon,
    usingSidearm,
    skin,
    laserMode,
    unlockedWeapons,
    customM4FbxBuffer,
    paused: gameState !== 'playing' || arStage !== 'playing',
    gameState,
    arCameraLive,
    flashlightOn,
    gyroEnabled,
    lang,
    onSwitchWeapon,
    onCombatProgress,
  });
  propsRef.current = {
    activeWeapon,
    renderWeapon: currentRenderWeapon,
    usingSidearm,
    skin,
    laserMode,
    unlockedWeapons,
    customM4FbxBuffer,
    paused: gameState !== 'playing' || arStage !== 'playing',
    gameState,
    arCameraLive,
    flashlightOn,
    gyroEnabled,
    lang,
    onSwitchWeapon,
    onCombatProgress,
  };

  const rangeControlsRef = useRef<{
    setTriggerHeld: (held: boolean) => void;
    triggerFireOnce: () => void;
    triggerReload: () => void;
    toggleAim: () => void;
    setAim: (aim: boolean) => void;
    throwGadget: (type: GadgetType) => void;
    setJoystickDelta: (nx: number, ny: number) => void;
    resetBattle: () => void;
    syncWeapon: () => void;
    syncSkin: () => void;
    notifyBanner: (text: string) => void;
    syncRemotePlayers: (players: Record<string, PublicNetworkPlayer>, myId: string | null) => void;
  } | null>(null);

  // Sync body dataset state for state hygiene
  useEffect(() => {
    document.body.dataset.state = gameState;
    return () => {
      delete document.body.dataset.state;
    };
  }, [gameState]);

  // Sync weapon switch or custom M4.fbx or sidearm toggle
  useEffect(() => {
    rangeControlsRef.current?.syncWeapon();
  }, [activeWeapon, usingSidearm, customM4FbxBuffer]);

  // Sync skin / laser switch
  useEffect(() => {
    rangeControlsRef.current?.syncSkin();
  }, [skin, laserMode]);

  // Check WebXR immersive-ar support cleanly (ARCore/Android Chrome)
  useEffect(() => {
    const xr = (navigator as Navigator & { xr?: { isSessionSupported: (m: string) => Promise<boolean> } }).xr;
    if (!xr?.isSessionSupported) return;
    xr.isSessionSupported('immersive-ar')
      .then((ok) => setWebxrArSupported(Boolean(ok)))
      .catch(() => setWebxrArSupported(false));
  }, []);

  // Mandatory Live Rear AR Camera Boot Sequence (blocks gameplay if denied/unavailable)
  const activeStreamRef = useRef<MediaStream | null>(null);
  useEffect(() => {
    let cancelled = false;
    let scanTimer = 0;

    const stopTracks = () => {
      activeStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      activeStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    setArStage('permission');
    setScanProgress(0);
    setArBlockedReason('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setArCameraLive(false);
      setArStage('blocked');
      setArBlockedReason(
        lang === 'fa'
          ? 'مرورگر یا دستگاه شما به دوربین پشت موبایل دسترسی ندارد. NOOR WAR AR بدون دوربین واقعی و قابلیت AR اجرا نمی‌شود.'
          : 'No rear camera hardware found. NOOR WAR AR requires a mobile rear camera and AR support.',
      );
      return;
    }

    const requestRearCamera = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode } },
            audio: false,
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        activeStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setArCameraLive(true);
        setArStage('scanning');

        const startedAt = performance.now();
        scanTimer = window.setInterval(() => {
          const pct = Math.min(100, Math.round(((performance.now() - startedAt) / 1800) * 100));
          setScanProgress(pct);
          if (pct >= 100) {
            window.clearInterval(scanTimer);
            setArStage((prev) => (prev === 'scanning' ? 'ready' : prev));
          }
        }, 120);
      } catch {
        if (!cancelled) {
          setArCameraLive(false);
          setArStage('blocked');
          setArBlockedReason(
            lang === 'fa'
              ? 'دسترسی دوربین پشت رد شد یا در دسترس نیست. لطفاً روی گوشی موبایل دسترسی دوربین را فعال کنید و دوباره تلاش کنید.'
              : 'Rear camera permission was denied or unavailable. Enable camera access on your phone and retry.',
          );
        }
      }
    };

    requestRearCamera();

    return () => {
      cancelled = true;
      window.clearInterval(scanTimer);
      stopTracks();
    };
  }, [facingMode, lang, cameraRetryNonce]);

  const handleStartArMatch = async () => {
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient?.requestPermission === 'function') {
      try {
        const res = await devOrient.requestPermission();
        setGyroEnabled(res === 'granted');
      } catch {
        setGyroEnabled(false);
      }
    }
    setArStage('playing');
  };

  // Sync mobile hardware torch when flashlight is toggled
  useEffect(() => {
    const track = activeStreamRef.current?.getVideoTracks()[0];
    if (!track || !track.applyConstraints) return;
    track
      .applyConstraints({ advanced: [{ torch: flashlightOn } as MediaTrackConstraintSet] })
      .catch(() => {
        // Ignore on devices without torch capability
      });
  }, [flashlightOn, arCameraLive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { renderer, isSoftwareGl } = createStudioRenderer(true);
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = applyStudioEnvironment(scene, renderer);

    const camera = new THREE.PerspectiveCamera(62, width / height, 0.03, 180);
    camera.position.set(0, 1.6, 0);
    scene.add(camera);

    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x0b1221, 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1e0, 2.05);
    key.position.set(6, 12, 8);
    key.castShadow = !isSoftwareGl;
    scene.add(key);

    // Tactical Weapon-Mounted Flashlight SpotLight
    const torchLight = new THREE.SpotLight(0xe0f2fe, 0, 28, Math.PI / 5, 0.45, 1.2);
    torchLight.position.set(0.18, -0.1, -0.3);
    const torchTarget = new THREE.Object3D();
    torchTarget.position.set(0, 0, -10);
    camera.add(torchLight);
    camera.add(torchTarget);
    torchLight.target = torchTarget;

    const textures = createProceduralTextureSet(renderer.capabilities.getMaxAnisotropy());
    const m4Bundle = createM4TextureBundle(renderer.capabilities.getMaxAnisotropy());
    const vfx = new LaserVfxPool(scene);

    // Subtle transparent floor calibration ring only (NO virtual grid or skybox replacing camera!)
    const floorRingGeo = new THREE.RingGeometry(1.1, 1.18, 48);
    floorRingGeo.rotateX(-Math.PI / 2);
    const floorRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const floorMesh = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorMesh.position.y = 0.01;
    floorMesh.visible = true;
    scene.add(floorMesh);

    // First-person weapon mount attached directly to camera
    const fpMount = new THREE.Group();
    fpMount.position.set(0.22, -0.2, -0.42);
    camera.add(fpMount);

    let fpAssembly: WeaponAssembly | null = null;
    let customFbx: LoadedM4FbxResult | null = null;
    let disposed = false;

    const weaponStates = new Map<RenderWeaponType, ReturnType<typeof createWeaponState>>();
    WEAPON_ORDER.forEach((id) => weaponStates.set(id, createWeaponState(id)));
    weaponStates.set('Pistol', {
      weaponId: 'M4',
      currentAmmo: SIDEARM_PISTOL_CONFIG.magazineSize,
      reserveEnergy: SIDEARM_PISTOL_CONFIG.magazineSize * 4,
      nextFireTime: 0,
      isReloading: false,
      reloadEndTime: 0,
      heat: 0,
      isOverheated: false,
      overheatEndTime: 0,
    });

    const clearCustomFbx = () => {
      if (customFbx) {
        fpMount.remove(customFbx.group);
        customFbx.dispose();
        customFbx = null;
      }
    };

    const syncWeapon = () => {
      if (fpAssembly) {
        fpMount.remove(fpAssembly.root);
        fpAssembly.dispose();
        fpAssembly = null;
      }
      clearCustomFbx();
      const p = propsRef.current;
      fpAssembly = buildWeaponAssembly(
        p.renderWeapon,
        p.skin,
        p.laserMode,
        textures,
        'LOD1',
        isSoftwareGl,
        m4Bundle,
        true,
      );
      fpAssembly.root.rotation.y = Math.PI / 2;
      fpAssembly.root.scale.setScalar(p.renderWeapon === 'Pistol' ? 0.85 : 0.78);
      fpMount.add(fpAssembly.root);

      if (p.renderWeapon === 'M4') {
        if (p.customM4FbxBuffer) {
          try {
            customFbx = parseM4FbxArrayBuffer(p.customM4FbxBuffer, m4Bundle, isSoftwareGl);
            fpMount.remove(fpAssembly.root);
            customFbx.group.rotation.y = Math.PI / 2;
            customFbx.group.scale.setScalar(0.78);
            fpMount.add(customFbx.group);
          } catch (err) {
            console.error('Failed to parse local M4.fbx in AR Range:', err);
          }
        } else {
          loadPublicM4Fbx(m4Bundle, isSoftwareGl).then((res) => {
            if (disposed) {
              res?.dispose();
              return;
            }
            if (res && propsRef.current.renderWeapon === 'M4' && !propsRef.current.customM4FbxBuffer) {
              clearCustomFbx();
              if (fpAssembly) fpMount.remove(fpAssembly.root);
              customFbx = res;
              customFbx.group.rotation.y = Math.PI / 2;
              customFbx.group.scale.setScalar(0.78);
              fpMount.add(customFbx.group);
            } else {
              res?.dispose();
            }
          });
        }
      }
    };

    const syncSkin = () => {
      const p = propsRef.current;
      fpAssembly?.applySkin(p.skin, p.laserMode);
    };

    syncWeapon();

    // Grounded Real-World AR Zombies & Titan Boss (standing firmly on calibrated floor y = 0)
    const enemies: EnemyEntity[] = [];
    const enemyHitboxes: THREE.Object3D[] = [];
    const sharedMats: THREE.Material[] = [];
    const sharedGeos: THREE.BufferGeometry[] = [];

    const hitboxGeo = new THREE.BoxGeometry(0.95, 1.95, 0.7);
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
    const shieldGeo = new THREE.RingGeometry(0.45, 0.54, 24);
    shieldGeo.rotateX(-Math.PI / 2);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.65 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0x5c6b58, roughness: 0.9, metalness: 0.05 });
    const bloodAccentMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.75, metalness: 0.08 });
    sharedGeos.push(hitboxGeo, shieldGeo);
    sharedMats.push(hitboxMat, trimMat, visorMat, boneMat, bloodAccentMat);

    const buildEnemyMesh = (archetype: EnemyArchetype, bodyMat: THREE.MeshStandardMaterial): THREE.Group => {
      const g = new THREE.Group();
      const s = archetype === 'boss' ? 1.85 : archetype === 'brute' ? 1.28 : archetype === 'runner' ? 0.92 : 1.0;

      const torsoGeo = new THREE.BoxGeometry(0.52, 0.66, 0.30);
      const headGeo = new THREE.SphereGeometry(0.17, 10, 10);
      const eyeGeo = new THREE.SphereGeometry(0.032, 6, 6);
      const armGeo = new THREE.BoxGeometry(0.14, 0.58, 0.14);
      const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.18);
      sharedGeos.push(torsoGeo, headGeo, eyeGeo, armGeo, legGeo);

      // Feet sit precisely on y = 0 (calibrated ground plane)
      const leftLeg = new THREE.Mesh(legGeo, trimMat);
      leftLeg.position.set(-0.14, 0.36, 0);
      g.add(leftLeg);
      const rightLeg = new THREE.Mesh(legGeo, trimMat);
      rightLeg.position.set(0.14, 0.36, 0);
      g.add(rightLeg);

      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.set(0, 1.05, 0);
      g.add(torso);

      const chestGore = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.32), bloodAccentMat);
      chestGore.position.set(0.04, 1.08, 0.01);
      g.add(chestGore);

      const head = new THREE.Mesh(headGeo, archetype === 'boss' ? bloodAccentMat : boneMat);
      head.position.set(0, 1.56, 0.05);
      g.add(head);

      const eyeL = new THREE.Mesh(eyeGeo, visorMat);
      eyeL.position.set(-0.065, 1.58, 0.19);
      const eyeR = new THREE.Mesh(eyeGeo, visorMat);
      eyeR.position.set(0.065, 1.58, 0.19);
      g.add(eyeL, eyeR);

      // Outstretched shambling arms aimed forward toward the player
      const armL = new THREE.Mesh(armGeo, bodyMat);
      armL.position.set(-0.34, 1.15, 0.24);
      armL.rotation.x = -Math.PI / 2.2;
      armL.name = 'armL';
      const armR = new THREE.Mesh(armGeo, bodyMat);
      armR.position.set(0.34, 1.15, 0.24);
      armR.rotation.x = -Math.PI / 2.35;
      armR.name = 'armR';
      g.add(armL, armR);

      if (archetype === 'boss') {
        const crown = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 8, 16), visorMat);
        crown.rotation.x = Math.PI / 2;
        crown.position.set(0, 1.78, 0.04);
        g.add(crown);
      }

      g.scale.setScalar(s);
      return g;
    };

    const specs: Array<{
      id: string;
      archetype: EnemyArchetype;
      en: string;
      fa: string;
      pos: THREE.Vector3;
      speed: number;
      rad: number;
      hp: number;
      shield: number;
    }> = [
      { id: 'e1', archetype: 'zombie', en: 'AR Shambler Zombie', fa: 'زامبی مهاجم', pos: new THREE.Vector3(-2.6, 0, -6.5), speed: 0.95, rad: 1.5, hp: 110, shield: 0 },
      { id: 'e2', archetype: 'runner', en: 'Fast Runner Zombie', fa: 'زامبی دونده', pos: new THREE.Vector3(3.2, 0, -7.8), speed: 1.65, rad: 1.8, hp: 85, shield: 0 },
      { id: 'e3', archetype: 'zombie', en: 'Street Stalker', fa: 'زامبی محیطی', pos: new THREE.Vector3(0.8, 0, -9.5), speed: 1.05, rad: 1.4, hp: 120, shield: 0 },
      { id: 'e4', archetype: 'brute', en: 'Armored Brute', fa: 'زامبی زرهی سنگین', pos: new THREE.Vector3(-4.2, 0, -10.5), speed: 0.68, rad: 1.2, hp: 210, shield: 60 },
      { id: 'e5', archetype: 'boss', en: 'TITAN BOSS', fa: 'باس تایتان', pos: new THREE.Vector3(0.0, 0, -12.8), speed: 0.52, rad: 1.1, hp: 620, shield: 140 },
    ];

    specs.forEach((spec, idx) => {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: spec.archetype === 'boss' ? 0x450a0a : spec.archetype === 'brute' ? 0x334155 : spec.archetype === 'runner' ? 0x3f6212 : 0x365314,
        emissive: spec.archetype === 'boss' ? 0xdc2626 : 0x4d7c0f,
        emissiveIntensity: spec.archetype === 'boss' ? 0.55 : 0.16,
        metalness: spec.archetype === 'brute' ? 0.55 : 0.12,
        roughness: 0.78,
      });
      const shieldMat = new THREE.MeshBasicMaterial({
        color: spec.archetype === 'boss' ? 0xef4444 : 0x22d3ee,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      });
      sharedMats.push(bodyMat, shieldMat);

      const group = buildEnemyMesh(spec.archetype, bodyMat);
      group.position.copy(spec.pos);
      scene.add(group);

      const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      shieldMesh.position.y = 0.03;
      group.add(shieldMesh);

      const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
      hitbox.position.y = 0.98;
      hitbox.userData.enemyIndex = idx;
      group.add(hitbox);
      enemyHitboxes.push(hitbox);

      enemies.push({
        archetype: spec.archetype,
        state: {
          id: spec.id,
          nameEn: spec.en,
          nameFa: spec.fa,
          maxHealth: spec.hp,
          health: spec.hp,
          maxShield: spec.shield,
          shield: spec.shield,
          active: true,
          respawnAt: 0,
        },
        group,
        bodyMat,
        shieldMesh,
        shieldMat,
        hitbox,
        basePos: spec.pos.clone(),
        phase: idx * 1.4,
        speed: spec.speed,
        radius: spec.rad,
        hitFlash: 0,
        attackWindup: 0,
        attackCooldown: 2.2 + idx * 1.1,
        stunTimer: 0,
        koTimer: 0,
      });
    });

    // Floating Holographic "+1 MAGAZINE" Hex-Shield Pickup (seen in video 00:05)
    const pickupMagGeo = new THREE.BoxGeometry(0.14, 0.42, 0.09);
    const pickupMagMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.4,
      metalness: 0.7,
      roughness: 0.25,
    });
    const pickupHexGeo = new THREE.IcosahedronGeometry(0.45, 0);
    const pickupHexMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });
    const pickupHitGeo = new THREE.SphereGeometry(0.6, 8, 8);
    sharedGeos.push(pickupMagGeo, pickupHexGeo, pickupHitGeo);
    sharedMats.push(pickupMagMat, pickupHexMat);

    const pickupSpecs = [
      new THREE.Vector3(1.6, 2.25, -7.2),
      new THREE.Vector3(-2.4, 2.35, -9.8),
    ];
    const pickups: MagPickupEntity[] = pickupSpecs.map((pos, idx) => {
      const group = new THREE.Group();
      group.position.copy(pos);
      const magBody = new THREE.Mesh(pickupMagGeo, pickupMagMat);
      magBody.rotation.z = 0.25;
      group.add(magBody);
      const hex = new THREE.Mesh(pickupHexGeo, pickupHexMat);
      group.add(hex);
      const hitbox = new THREE.Mesh(pickupHitGeo, hitboxMat);
      hitbox.userData.pickupIndex = idx;
      group.add(hitbox);
      scene.add(group);
      return {
        group,
        hitbox,
        active: true,
        respawnAt: 0,
        basePos: pos.clone(),
      };
    });

    // Combat & Simulation State
    let playerHp = MAX_PLAYER_HP;
    let score = 0;
    let totalHits = 0;
    let totalElims = 0;
    let wave = 1;
    let elapsedSec = 0;
    let hitmarkerTimer = 0;
    let lastHitShield = false;
    let damageFlash = 0;
    let swapFlashTimer = 0;
    let bannerText: string | null = null;
    let bannerTimer = 0;
    let gadgets = createInitialGadgets();

    let isAiming = false;
    let isTriggerHeld = false;
    let joystickX = 0;
    let joystickY = 0;
    let yaw = 0;
    let pitch = 0;
    let recoilZ = 0;
    let recoilPitch = 0;
    let cameraShakeTrauma = 0;
    let boltKick = 0;
    let simTime = 0;
    let hitstopTimer = 0;
    let nextPopupId = 1;

    const grenades: ThrownGrenade[] = [];
    const shockwaves: ShockwaveRing[] = [];
    const enemyBolts: EnemyBolt[] = [];
    const worldDmgs: FloatingWorldDmg[] = [];

    const raycaster = new THREE.Raycaster();
    const centerNdc = new THREE.Vector2(0, 0);
    const muzzleWorld = new THREE.Vector3();
    const missEnd = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    const projVec = new THREE.Vector3();
    const tmpVec = new THREE.Vector3();
    const keys = new Set<string>();

    const showBanner = (text: string, duration = 2.0) => {
      bannerText = text;
      bannerTimer = duration;
    };

    const spawnDamagePopup = (pos: THREE.Vector3, value: number, isCrit: boolean) => {
      worldDmgs.push({
        id: nextPopupId++,
        value: Math.round(value),
        worldPos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.22, 0)),
        age: 0,
        isCrit,
      });
      if (worldDmgs.length > 10) worldDmgs.shift();
    };

    const spawnShockwave = (pos: THREE.Vector3, colorHex: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.75,
        wireframe: true,
      });
      const mesh = new THREE.Mesh(shieldGeo, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.5);
      scene.add(mesh);
      shockwaves.push({ mesh, mat, age: 0, maxAge: 0.45 });
    };

    const collectPickup = (idx: number) => {
      const pk = pickups[idx];
      if (!pk || !pk.active) return;
      pk.active = false;
      pk.group.visible = false;
      pk.respawnAt = simTime + 14;

      const p = propsRef.current;
      const rw = p.renderWeapon;
      const cfg = getBattleWeaponCfg(rw);
      const st = weaponStates.get(rw)!;
      const nextRes = collectMagazinePickup(st.reserveEnergy, cfg.magazineSize, 8);
      weaponStates.set(rw, { ...st, reserveEnergy: nextRes });
      playerHp = Math.min(MAX_PLAYER_HP, playerHp + 45);
      weaponAudio.playPickup();
      showBanner(DICT[p.lang].plusOneMag, 2.2);
    };

    // Remote Multiplayer 3D AR Soldier Avatars
    interface RemoteAvatarEntity {
      data: PublicNetworkPlayer;
      group: THREE.Group;
      weaponMount: THREE.Group;
      weaponAssembly: WeaponAssembly | null;
      currentWeapon: RenderWeaponType;
      bodyMat: THREE.MeshStandardMaterial;
      hitbox: THREE.Mesh;
      targetPos: THREE.Vector3;
      targetYaw: number;
      hitFlash: number;
    }

    const remoteAvatars = new Map<string, RemoteAvatarEntity>();
    const remoteHitboxes: THREE.Mesh[] = [];
    const remoteBodyGeo = new THREE.BoxGeometry(0.46, 0.56, 0.24);
    const remoteChestGeo = new THREE.BoxGeometry(0.38, 0.34, 0.28);
    const remoteShoulderGeo = new THREE.BoxGeometry(0.18, 0.16, 0.22);
    const remoteLegGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.78, 8);
    const remoteHeadGeo = new THREE.SphereGeometry(0.19, 12, 10);
    const remoteVisorGeo = new THREE.BoxGeometry(0.28, 0.09, 0.16);
    const remoteHitGeo = new THREE.CylinderGeometry(0.48, 0.48, 1.8, 8);
    sharedGeos.push(
      remoteBodyGeo,
      remoteChestGeo,
      remoteShoulderGeo,
      remoteLegGeo,
      remoteHeadGeo,
      remoteVisorGeo,
      remoteHitGeo,
    );

    const rebuildRemoteWeapon = (ent: RemoteAvatarEntity, weapon: RenderWeaponType) => {
      if (ent.weaponAssembly) {
        ent.weaponMount.remove(ent.weaponAssembly.root);
        ent.weaponAssembly.dispose();
        ent.weaponAssembly = null;
      }
      const wAsm = buildWeaponAssembly(
        weapon,
        propsRef.current.skin,
        propsRef.current.laserMode,
        textures,
        'LOD2',
        isSoftwareGl,
        m4Bundle,
        false,
      );
      wAsm.root.rotation.y = Math.PI / 2;
      wAsm.root.scale.setScalar(weapon === 'Pistol' ? 1.05 : 0.92);
      ent.weaponMount.add(wAsm.root);
      ent.weaponAssembly = wAsm;
      ent.currentWeapon = weapon;
    };

    const rebuildRemoteHitboxes = () => {
      remoteHitboxes.length = 0;
      remoteAvatars.forEach((ent) => {
        if (ent.data.alive) remoteHitboxes.push(ent.hitbox);
      });
    };

    const syncRemotePlayers = (players: Record<string, PublicNetworkPlayer>, myId: string | null) => {
      const seen = new Set<string>();
      Object.values(players).forEach((pl) => {
        if (pl.id === myId) {
          // Snap initial spawn if first time joining room
          if (!localSpawnSynced && pl.pos) {
            camera.position.set(pl.pos.x, pl.pos.y, pl.pos.z);
            yaw = pl.yaw;
            playerHp = pl.hp;
            localSpawnSynced = true;
          }
          return;
        }
        seen.add(pl.id);
        let ent = remoteAvatars.get(pl.id);
        if (!ent) {
          const group = new THREE.Group();
          group.position.set(pl.pos.x, pl.pos.y - 1.65, pl.pos.z);

          const bodyMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(pl.colorHex || '#38bdf8'),
            emissive: new THREE.Color(pl.colorHex || '#38bdf8'),
            emissiveIntensity: 0.45,
            roughness: 0.35,
            metalness: 0.65,
          });
          sharedMats.push(bodyMat);

          const torso = new THREE.Mesh(remoteBodyGeo, bodyMat);
          torso.position.y = 1.08;
          group.add(torso);

          const chestPlate = new THREE.Mesh(remoteChestGeo, trimMat);
          chestPlate.position.set(0, 1.14, -0.02);
          group.add(chestPlate);

          [-0.29, 0.29].forEach((sx) => {
            const shoulder = new THREE.Mesh(remoteShoulderGeo, bodyMat);
            shoulder.position.set(sx, 1.28, 0);
            group.add(shoulder);
          });

          [-0.125, 0.125].forEach((lx) => {
            const leg = new THREE.Mesh(remoteLegGeo, trimMat);
            leg.position.set(lx, 0.42, 0);
            group.add(leg);
          });

          const head = new THREE.Mesh(remoteHeadGeo, trimMat);
          head.position.y = 1.58;
          group.add(head);

          const visor = new THREE.Mesh(remoteVisorGeo, visorMat);
          visor.position.set(0, 1.59, -0.14);
          group.add(visor);

          const weaponMount = new THREE.Group();
          weaponMount.position.set(0.32, 1.2, -0.34);
          group.add(weaponMount);

          const hitbox = new THREE.Mesh(remoteHitGeo, hitboxMat);
          hitbox.position.y = 0.95;
          hitbox.userData.remotePlayerId = pl.id;
          group.add(hitbox);

          scene.add(group);
          ent = {
            data: pl,
            group,
            weaponMount,
            weaponAssembly: null,
            currentWeapon: pl.weapon,
            bodyMat,
            hitbox,
            targetPos: new THREE.Vector3(pl.pos.x, pl.pos.y - 1.65, pl.pos.z),
            targetYaw: pl.yaw,
            hitFlash: 0,
          };
          rebuildRemoteWeapon(ent, pl.weapon);
          remoteAvatars.set(pl.id, ent);
        } else {
          ent.data = pl;
          ent.targetPos.set(pl.pos.x, pl.pos.y - 1.65, pl.pos.z);
          ent.targetYaw = pl.yaw;
          if (ent.currentWeapon !== pl.weapon) {
            rebuildRemoteWeapon(ent, pl.weapon);
          }
        }
        ent.group.visible = pl.alive;
      });

      for (const [id, ent] of remoteAvatars.entries()) {
        if (!seen.has(id)) {
          scene.remove(ent.group);
          ent.weaponAssembly?.dispose();
          remoteAvatars.delete(id);
        }
      }
      if (!myId) localSpawnSynced = false;
      rebuildRemoteHitboxes();
    };

    let localSpawnSynced = false;
    let netSyncAccum = 0;

    mpCallbacksRef.current = {
      onRemoteFire: (ev) => {
        const origin = new THREE.Vector3(ev.origin.x, ev.origin.y, ev.origin.z);
        const end = new THREE.Vector3(ev.endPoint.x, ev.endPoint.y, ev.endPoint.z);
        vfx.spawnBeam(origin, end, ev.laserMode, ev.weapon === 'Sniper' ? 1.4 : 0.95);
        vfx.spawnImpactSparks(end, ev.laserMode, 8);
        weaponAudio.playFire(ev.weapon);
      },
      onRemoteGadget: (ev) => {
        const color = ev.gadgetType === 'frag' ? 0xf97316 : ev.gadgetType === 'emp' ? 0x22d3ee : 0x60a5fa;
        const gGeo = new THREE.SphereGeometry(0.11, 10, 10);
        const gMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: color, emissiveIntensity: 1.8 });
        sharedGeos.push(gGeo);
        sharedMats.push(gMat);
        const mesh = new THREE.Mesh(gGeo, gMat);
        mesh.position.set(ev.pos.x, ev.pos.y, ev.pos.z);
        scene.add(mesh);
        grenades.push({
          type: ev.gadgetType,
          mesh,
          pos: mesh.position.clone(),
          vel: new THREE.Vector3(ev.vel.x, ev.vel.y, ev.vel.z),
          fuse: 0.55,
          isRemote: true,
        });
      },
      onPlayerDamaged: (ev) => {
        const n = netRef.current;
        if (ev.targetId === n.myPlayerId) {
          playerHp = ev.hp;
          damageFlash = 0.85;
          cameraShakeTrauma = Math.min(1, cameraShakeTrauma + 0.35);
          weaponAudio.playPlayerHit();
          if (ev.eliminated) {
            showBanner(`${ev.attackerName} ⚡`, 2.6);
          }
        } else {
          const ent = remoteAvatars.get(ev.targetId);
          if (ent) {
            ent.hitFlash = 0.16;
            ent.group.visible = ev.alive;
            if (ev.attackerId === n.myPlayerId) {
              hitmarkerTimer = 0.2;
              totalHits += 1;
              score += ev.eliminated ? 150 : 25;
              if (ev.eliminated) {
                totalElims += 1;
                weaponAudio.playElimination();
                showBanner(`${ev.targetName} ELIMINATED`, 2.0);
                propsRef.current.onCombatProgress(50, 1, 1);
              } else {
                weaponAudio.playImpact(false);
                propsRef.current.onCombatProgress(12, 1, 0);
              }
              spawnDamagePopup(
                ent.group.position.clone().add(new THREE.Vector3(0, 1.35, 0)),
                ev.damage,
                ev.isCrit,
              );
            }
          }
        }
        rebuildRemoteHitboxes();
        syncHudNow();
      },
      onPlayerRespawned: (pl) => {
        const n = netRef.current;
        if (pl.id === n.myPlayerId) {
          playerHp = pl.hp;
          camera.position.set(pl.pos.x, pl.pos.y, pl.pos.z);
          yaw = pl.yaw;
          showBanner('RESPAWNED', 1.5);
        } else {
          const ent = remoteAvatars.get(pl.id);
          if (ent) {
            ent.data = pl;
            ent.group.visible = true;
            ent.group.position.set(pl.pos.x, pl.pos.y - 1.65, pl.pos.z);
          }
          rebuildRemoteHitboxes();
        }
        syncHudNow();
      },
    };

    const syncHudNow = () => {
      const p = propsRef.current;
      const rw = p.renderWeapon;
      const st = weaponStates.get(rw)!;
      const cfg = getBattleWeaponCfg(rw);

      const radarBlips: Array<RadarBlip & { kind: 'enemy' | 'pickup' | 'player' }> = [];
      enemies.forEach((e) => {
        if (!e.state.active || e.koTimer > 0) return;
        const b = projectToRadar(yaw, e.group.position.x - camera.position.x, e.group.position.z - camera.position.z, 24);
        radarBlips.push({ ...b, kind: 'enemy' });
      });
      remoteAvatars.forEach((ent) => {
        if (!ent.data.alive) return;
        const b = projectToRadar(yaw, ent.group.position.x - camera.position.x, ent.group.position.z - camera.position.z, 24);
        radarBlips.push({ ...b, kind: 'player' });
      });
      pickups.forEach((pk) => {
        if (!pk.active) return;
        const b = projectToRadar(yaw, pk.group.position.x - camera.position.x, pk.group.position.z - camera.position.z, 24);
        radarBlips.push({ ...b, kind: 'pickup' });
      });

      const remoteTags: RemoteHudTag[] = [];
      remoteAvatars.forEach((ent) => {
        if (!ent.data.alive) return;
        projVec.set(ent.group.position.x, ent.group.position.y + 1.95, ent.group.position.z).project(camera);
        if (projVec.z >= -1 && projVec.z <= 1) {
          remoteTags.push({
            id: ent.data.id,
            name: ent.data.name,
            hp: ent.data.hp,
            maxHp: ent.data.maxHp,
            weapon: ent.data.weapon,
            xPct: (projVec.x * 0.5 + 0.5) * 100,
            yPct: (-projVec.y * 0.5 + 0.5) * 100,
            colorHex: ent.data.colorHex,
            alive: ent.data.alive,
          });
        }
      });

      const damagePopups: FloatingDamagePopup[] = [];
      worldDmgs.forEach((d) => {
        projVec.copy(d.worldPos).project(camera);
        if (projVec.z >= -1 && projVec.z <= 1) {
          damagePopups.push({
            id: d.id,
            value: d.value,
            xPct: (projVec.x * 0.5 + 0.5) * 100,
            yPct: (-projVec.y * 0.5 + 0.5) * 100 - d.age * 11,
            isCrit: d.isCrit,
            alpha: Math.max(0, 1 - d.age / 0.85),
          });
        }
      });

      setHud({
        ammo: st.currentAmmo,
        maxAmmo: cfg.magazineSize,
        reserve: st.reserveEnergy,
        heat: Math.round(st.heat),
        isReloading: st.isReloading,
        isOverheated: st.isOverheated,
        playerHp,
        score,
        hits: totalHits,
        eliminations: totalElims,
        wave,
        elapsedSec,
        hitmarkerActive: hitmarkerTimer > 0,
        hitShield: lastHitShield,
        damageFlash,
        isAiming,
        usingSidearm: p.usingSidearm,
        swapFlash: swapFlashTimer > 0,
        bannerText,
        gadgets,
        radarBlips,
        damagePopups,
        remoteTags,
      });
    };

    const performFire = () => {
      const p = propsRef.current;
      if (p.paused) return;
      const rw = p.renderWeapon;
      const cfg = getBattleWeaponCfg(rw);
      const current = weaponStates.get(rw)!;
      const res = attemptFire(current, simTime, cfg as never);
      weaponStates.set(rw, res.state);

      if (!res.fired) {
        if (res.reason === 'empty') {
          weaponAudio.playEmpty();
          const rel = startReload(res.state, simTime, cfg as never);
          weaponStates.set(rw, rel);
          if (rel.isReloading) weaponAudio.playReload();
        } else if (res.reason === 'overheated') {
          weaponAudio.playOverheat();
        }
        syncHudNow();
        return;
      }

      if (res.triggeredOverheat) {
        weaponAudio.playOverheat();
      }
      weaponAudio.playFire(rw);

      recoilZ = cfg.recoilKick * 1.15;
      recoilPitch = cfg.recoilKick * 0.42;
      boltKick = 1.0;

      camera.updateMatrixWorld(true);
      const activeMuzzle = customFbx ? customFbx.muzzlePoint : fpAssembly ? fpAssembly.muzzlePoint : null;
      if (activeMuzzle) {
        activeMuzzle.getWorldPosition(muzzleWorld);
      } else {
        muzzleWorld.copy(camera.position);
      }

      raycaster.setFromCamera(centerNdc, camera);

      // Check holographic +1 MAGAZINE pickup shoot-to-collect
      const activePickupHits = raycaster.intersectObjects(
        pickups.filter((pk) => pk.active).map((pk) => pk.hitbox),
        false,
      );
      if (activePickupHits.length > 0 && activePickupHits[0].distance <= 24) {
        const pIdx = activePickupHits[0].object.userData.pickupIndex as number;
        vfx.spawnBeam(muzzleWorld, activePickupHits[0].point, 'cyan', 1.1, activeMuzzle);
        vfx.spawnImpactSparks(activePickupHits[0].point, 'cyan', 12);
        collectPickup(pIdx);
        syncHudNow();
        return;
      }

      const hitTargets = [...enemyHitboxes, ...remoteHitboxes];
      const intersects = raycaster.intersectObjects(hitTargets, false);
      let endPoint: THREE.Vector3;
      let hitRemotePlayerId: string | undefined;
      let hitRemoteCrit = false;

      if (intersects.length > 0 && intersects[0].distance <= cfg.range) {
        const hit = intersects[0];
        endPoint = hit.point;
        const rPid = hit.object.userData.remotePlayerId as string | undefined;
        if (rPid) {
          const ent = remoteAvatars.get(rPid);
          hitRemotePlayerId = rPid;
          hitRemoteCrit = ent ? hit.point.y > ent.group.position.y + 1.35 : false;
          vfx.spawnImpactSparks(hit.point, p.laserMode, 12);
        } else {
          const eIdx = hit.object.userData.enemyIndex as number;
          const enemy = enemies[eIdx];
          if (enemy && enemy.state.active && enemy.koTimer <= 0) {
            const isCrit = hit.point.y > enemy.group.position.y + 0.35;
            const dealt = isCrit ? Math.round(cfg.damage * 1.45) : cfg.damage;
            const hitRes = applyLaserDamage(enemy.state, dealt, simTime, 3.0);
            enemy.state = hitRes.target;
            enemy.hitFlash = 0.14;
            hitmarkerTimer = 0.18;
            lastHitShield = hitRes.shieldDamage > 0;
            totalHits += 1;

            spawnDamagePopup(hit.point, dealt, isCrit);
            vfx.spawnBloodSplash(hit.point, hitRes.eliminated ? 22 : 10);
            vfx.spawnSmokeBurst(hit.point, hitRes.eliminated ? 10 : 3);
            vfx.spawnImpactSparks(hit.point, p.laserMode, hitRes.eliminated ? 18 : 8);

            if (hitRes.eliminated) {
              enemy.koTimer = 0.45;
              hitstopTimer = 0.04;
              cameraShakeTrauma = Math.min(1, cameraShakeTrauma + (enemy.archetype === 'boss' ? 0.65 : 0.35));
              spawnShockwave(enemy.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)), enemy.archetype === 'boss' ? 0xef4444 : 0xf97316);
              totalElims += 1;
              score += (enemy.archetype === 'boss' ? 500 : 120) + wave * 25;
              if (totalElims % 5 === 0) {
                wave += 1;
                showBanner(`WAVE ${wave}`, 2.0);
              }
              weaponAudio.playElimination();
              p.onCombatProgress(enemy.archetype === 'boss' ? 140 : 45, 1, 1);
            } else {
              score += 20;
              weaponAudio.playImpact(lastHitShield);
              p.onCombatProgress(10, 1, 0);
            }
          }
        }
      } else {
        camera.getWorldDirection(camDir);
        missEnd.copy(camera.position).addScaledVector(camDir, Math.min(cfg.range, 48));
        endPoint = missEnd;
      }

      if (netRef.current.status === 'connected') {
        netRef.current.sendPlayerFire({
          weapon: rw,
          origin: { x: muzzleWorld.x, y: muzzleWorld.y, z: muzzleWorld.z },
          endPoint: { x: endPoint.x, y: endPoint.y, z: endPoint.z },
          laserMode: p.laserMode,
          targetPlayerId: hitRemotePlayerId,
          isCrit: hitRemoteCrit,
        });
      }

      vfx.spawnBeam(muzzleWorld, endPoint, p.laserMode, cfg.id === 'Sniper' ? 1.4 : 0.95, activeMuzzle);
      syncHudNow();
    };

    const performReload = () => {
      const p = propsRef.current;
      const rw = p.renderWeapon;
      const cfg = getBattleWeaponCfg(rw);
      const current = weaponStates.get(rw)!;
      const next = startReload(current, simTime, cfg as never);
      if (next.isReloading && !current.isReloading) {
        weaponAudio.playReload();
      }
      weaponStates.set(rw, next);
      syncHudNow();
    };

    const throwGadget = (type: GadgetType) => {
      if (propsRef.current.paused) return;
      const res = consumeGadget(gadgets, type);
      if (!res.ok) return;
      gadgets = res.stocks;
      weaponAudio.playSwitch();

      camera.getWorldDirection(camDir);
      const color = type === 'frag' ? 0xf97316 : type === 'emp' ? 0x22d3ee : 0x60a5fa;
      const gGeo = new THREE.SphereGeometry(0.11, 10, 10);
      const gMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: color, emissiveIntensity: 1.8 });
      sharedGeos.push(gGeo);
      sharedMats.push(gMat);

      const mesh = new THREE.Mesh(gGeo, gMat);
      mesh.position.copy(camera.position).addScaledVector(camDir, 0.8);
      mesh.position.y -= 0.12;
      scene.add(mesh);

      const vel = camDir.clone().multiplyScalar(17).add(new THREE.Vector3(0, 3.6, 0));
      grenades.push({
        type,
        mesh,
        pos: mesh.position.clone(),
        vel,
        fuse: 0.55,
      });
      if (netRef.current.status === 'connected') {
        netRef.current.sendPlayerGadget({
          gadgetType: type,
          pos: { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
          vel: { x: vel.x, y: vel.y, z: vel.z },
        });
      }
      syncHudNow();
    };

    const resetBattle = () => {
      playerHp = MAX_PLAYER_HP;
      score = 0;
      totalHits = 0;
      totalElims = 0;
      wave = 1;
      elapsedSec = 0;
      damageFlash = 0;
      gadgets = createInitialGadgets();
      WEAPON_ORDER.forEach((id) => weaponStates.set(id, createWeaponState(id)));
      weaponStates.set('Pistol', {
        weaponId: 'M4',
        currentAmmo: SIDEARM_PISTOL_CONFIG.magazineSize,
        reserveEnergy: SIDEARM_PISTOL_CONFIG.magazineSize * 4,
        nextFireTime: 0,
        isReloading: false,
        reloadEndTime: 0,
        heat: 0,
        isOverheated: false,
        overheatEndTime: 0,
      });
      enemies.forEach((e, idx) => {
        e.state.health = e.state.maxHealth;
        e.state.shield = e.state.maxShield;
        e.state.active = true;
        e.koTimer = 0;
        e.stunTimer = 0;
        e.attackWindup = 0;
        e.attackCooldown = 2.0 + idx;
        e.group.visible = true;
        e.group.rotation.set(0, 0, 0);
        e.group.position.copy(e.basePos);
      });
      pickups.forEach((pk) => {
        pk.active = true;
        pk.group.visible = true;
      });
      setGameState('playing');
    };

    rangeControlsRef.current = {
      setTriggerHeld: (held: boolean) => {
        isTriggerHeld = held;
        if (held) performFire();
      },
      triggerFireOnce: performFire,
      triggerReload: performReload,
      toggleAim: () => {
        isAiming = !isAiming;
        syncHudNow();
      },
      setAim: (aim: boolean) => {
        isAiming = aim;
        syncHudNow();
      },
      throwGadget,
      setJoystickDelta: (nx: number, ny: number) => {
        joystickX = nx;
        joystickY = ny;
      },
      resetBattle,
      syncWeapon,
      syncSkin,
      notifyBanner: (text: string) => {
        swapFlashTimer = 0.35;
        showBanner(text, 1.4);
      },
      syncRemotePlayers,
    };

    // Mouse / Touch Aim + Gyroscope DeviceOrientation Listeners
    const dom = renderer.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.paused) return;
      if (e.button === 2) {
        isAiming = true;
        return;
      }
      if (e.button === 0) {
        isTriggerHeld = true;
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        performFire();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (propsRef.current.paused) return;
      if (document.pointerLockElement === dom) {
        yaw -= e.movementX * 0.0022;
        pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -0.62, 0.72);
      } else if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        yaw -= dx * 0.0036;
        pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -0.62, 0.72);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) isAiming = false;
      if (e.button === 0) {
        isTriggerHeld = false;
        dragging = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    let prevGyroAlpha: number | null = null;
    let prevGyroBeta: number | null = null;
    const onDeviceOrientation = (ev: DeviceOrientationEvent) => {
      if (!propsRef.current.gyroEnabled || propsRef.current.paused) {
        prevGyroAlpha = null;
        prevGyroBeta = null;
        return;
      }
      if (ev.alpha == null || ev.beta == null) return;
      if (prevGyroAlpha !== null && prevGyroBeta !== null) {
        let dA = ev.alpha - prevGyroAlpha;
        if (dA > 180) dA -= 360;
        if (dA < -180) dA += 360;
        const dB = ev.beta - prevGyroBeta;
        yaw += THREE.MathUtils.degToRad(dA);
        pitch = THREE.MathUtils.clamp(pitch + THREE.MathUtils.degToRad(dB), -0.62, 0.72);
      }
      prevGyroAlpha = ev.alpha;
      prevGyroBeta = ev.beta;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keys.add(code);
      if (code === 'KeyP' || code === 'Escape') {
        setGameState((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
        isTriggerHeld = false;
        isAiming = false;
        return;
      }
      if (propsRef.current.paused) return;

      if (code === 'KeyR') performReload();
      if (code === 'KeyG') throwGadget('frag');
      if (code === 'KeyQ') throwGadget('emp');
      if (code === 'KeyE') throwGadget('cryo');
      if (code === 'Space') {
        e.preventDefault();
        performFire();
      }
      if (code.startsWith('Digit')) {
        const idx = Number(code.replace('Digit', '')) - 1;
        if (idx >= 0 && idx < WEAPON_ORDER.length) {
          const targetW = WEAPON_ORDER[idx];
          if (propsRef.current.unlockedWeapons.includes(targetW)) {
            setUsingSidearm(false);
            weaponAudio.playSwitch();
            propsRef.current.onSwitchWeapon(targetW);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => {
      keys.clear();
      isTriggerHeld = false;
      isAiming = false;
      dragging = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('deviceorientation', onDeviceOrientation);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let frameId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const p = propsRef.current;

      // ALWAYS transparent WebGL over real-world rear camera feed (no virtual background replacement!)
      renderer.setClearColor(0x000000, 0);
      floorMesh.visible = true;
      torchLight.intensity = p.flashlightOn ? 4.5 : 0;

      if (!p.paused) {
        elapsedSec += dt;
        const simDt = hitstopTimer > 0 ? 0 : dt;
        if (hitstopTimer > 0) hitstopTimer = Math.max(0, hitstopTimer - dt);

        simTime += simDt;
        const rw = p.renderWeapon;
        const cfg = getBattleWeaponCfg(rw);
        const prev = weaponStates.get(rw)!;
        const nextState = stepWeaponCooldown(prev, simDt, simTime, cfg as never);
        weaponStates.set(rw, nextState);

        if (isTriggerHeld && cfg.automatic) {
          performFire();
        }

        // Keyboard + Virtual Joystick aiming
        const lookSpeed = 1.65;
        if (keys.has('ArrowLeft') || keys.has('KeyA')) yaw += lookSpeed * dt;
        if (keys.has('ArrowRight') || keys.has('KeyD')) yaw -= lookSpeed * dt;
        if (keys.has('ArrowUp') || keys.has('KeyW')) pitch = THREE.MathUtils.clamp(pitch + lookSpeed * 0.7 * dt, -0.62, 0.72);
        if (keys.has('ArrowDown') || keys.has('KeyS')) pitch = THREE.MathUtils.clamp(pitch - lookSpeed * 0.7 * dt, -0.62, 0.72);
        if (Math.abs(joystickX) > 0.05 || Math.abs(joystickY) > 0.05) {
          yaw -= joystickX * 1.9 * dt;
          pitch = THREE.MathUtils.clamp(pitch - joystickY * 1.3 * dt, -0.62, 0.72);
        }

        cameraShakeTrauma = Math.max(0, cameraShakeTrauma - dt * 1.8);
        const shakeAmt = cameraShakeTrauma * cameraShakeTrauma * 0.04;
        camera.rotation.order = 'YXZ';
        camera.rotation.y = yaw + (Math.random() - 0.5) * shakeAmt;
        camera.rotation.x = pitch + recoilPitch + (Math.random() - 0.5) * shakeAmt;

        const targetFov = isAiming ? cfg.adsFov : 62;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 12, dt);
          camera.updateProjectionMatrix();
        }

        recoilZ = THREE.MathUtils.damp(recoilZ, 0, 18, dt);
        recoilPitch = THREE.MathUtils.damp(recoilPitch, 0, 16, dt);
        boltKick = THREE.MathUtils.damp(boltKick, 0, 15, dt);
        damageFlash = Math.max(0, damageFlash - dt * 1.9);
        if (swapFlashTimer > 0) swapFlashTimer = Math.max(0, swapFlashTimer - dt);
        if (bannerTimer > 0) {
          bannerTimer -= dt;
          if (bannerTimer <= 0) bannerText = null;
        }

        const targetMountX = isAiming ? 0.0 : p.renderWeapon === 'Pistol' ? 0.16 : 0.165;
        const targetMountY = isAiming ? -0.145 : p.renderWeapon === 'Pistol' ? -0.16 : -0.155;
        const targetMountZ = isAiming ? -0.34 : p.renderWeapon === 'Pistol' ? -0.38 : -0.37;
        const swayX = Math.cos(simTime * 1.4) * (isAiming ? 0.001 : 0.004);
        const swayY = Math.sin(simTime * 2.2) * (isAiming ? 0.001 : 0.005);

        fpMount.position.x = THREE.MathUtils.damp(fpMount.position.x, targetMountX + swayX, 14, dt);
        fpMount.position.y = THREE.MathUtils.damp(fpMount.position.y, targetMountY + swayY, 14, dt);
        fpMount.position.z = THREE.MathUtils.damp(fpMount.position.z, targetMountZ + recoilZ, 16, dt);

        if (fpAssembly || customFbx) {
          const prog = nextState.isReloading
            ? 1 - Math.max(0, nextState.reloadEndTime - simTime) / cfg.reloadTime
            : 0;
          fpAssembly?.setHeatGlow(nextState.heat / 100);
          fpAssembly?.setBoltKick(boltKick);
          fpAssembly?.setReloadProgress(prog);
          customFbx?.setReloadProgress(prog);
        }

        // Update Pickups (+1 MAGAZINE floating rotating hex shield)
        pickups.forEach((pk, idx) => {
          if (!pk.active) {
            if (simTime >= pk.respawnAt) {
              pk.active = true;
              pk.group.visible = true;
            }
            return;
          }
          pk.group.position.y = pk.basePos.y + Math.sin(simTime * 2.4 + idx) * 0.14;
          pk.group.rotation.y += simDt * 1.5;
        });

        // Update Thrown Grenades
        for (let i = grenades.length - 1; i >= 0; i--) {
          const g = grenades[i];
          g.fuse -= simDt;
          g.vel.y -= 9.8 * simDt;
          g.pos.addScaledVector(g.vel, simDt);
          g.mesh.position.copy(g.pos);
          g.mesh.rotation.x += simDt * 6;
          g.mesh.rotation.z += simDt * 4;
          if (g.fuse <= 0) {
            const blastColor = g.type === 'frag' ? 0xf97316 : g.type === 'emp' ? 0x22d3ee : 0x93c5fd;
            spawnShockwave(g.pos, blastColor);
            vfx.spawnImpactSparks(g.pos, g.type === 'frag' ? 'red' : 'cyan', 26);
            vfx.spawnSmokeBurst(g.pos, 12);
            weaponAudio.playExplosion();
            cameraShakeTrauma = Math.min(1, cameraShakeTrauma + 0.55);

            enemies.forEach((enemy) => {
              if (!enemy.state.active || enemy.koTimer > 0) return;
              const dist = enemy.group.position.distanceTo(g.pos);
              if (dist <= 9.5) {
                const dmg = g.type === 'frag' ? 95 : g.type === 'emp' ? 65 : 55;
                if (g.type === 'emp') enemy.stunTimer = 2.8;
                if (g.type === 'cryo') enemy.stunTimer = 1.8;
                const hitRes = applyLaserDamage(enemy.state, dmg, simTime, 3.0);
                enemy.state = hitRes.target;
                enemy.hitFlash = 0.2;
                spawnDamagePopup(enemy.group.position, dmg, true);
                if (hitRes.eliminated) {
                  enemy.koTimer = 0.35;
                  totalElims += 1;
                  score += 140;
                  p.onCombatProgress(45, 1, 1);
                }
              }
            });
            if (g.type === 'cryo' && !g.isRemote) {
              playerHp = Math.min(MAX_PLAYER_HP, playerHp + 65);
            }
            if (!g.isRemote && netRef.current.status === 'connected') {
              netRef.current.sendGadgetExplode({
                gadgetType: g.type,
                pos: { x: g.pos.x, y: g.pos.y, z: g.pos.z },
              });
            }

            scene.remove(g.mesh);
            grenades.splice(i, 1);
          }
        }

        // Interpolate Remote Multiplayer Avatars
        remoteAvatars.forEach((ent) => {
          ent.group.position.lerp(ent.targetPos, Math.min(1, dt * 12));
          ent.group.rotation.y = ent.targetYaw;
          if (ent.hitFlash > 0) {
            ent.hitFlash -= dt;
            ent.bodyMat.emissive.setHex(0xffffff);
            ent.bodyMat.emissiveIntensity = 2.5;
          } else {
            ent.bodyMat.emissive.set(ent.data.colorHex || '#38bdf8');
            ent.bodyMat.emissiveIntensity = 0.45;
          }
        });

        // Throttled 15Hz Player State Network Broadcast
        if (netRef.current.status === 'connected') {
          netSyncAccum += dt;
          if (netSyncAccum >= 0.065) {
            netSyncAccum = 0;
            netRef.current.sendPlayerUpdate({
              pos: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
              yaw,
              pitch,
              weapon: rw,
              isAiming,
            });
          }
        }

        // Update Shockwaves
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.age += dt;
          const k = sw.age / sw.maxAge;
          sw.mesh.scale.setScalar(0.5 + k * 5.2);
          sw.mat.opacity = Math.max(0, 0.8 * (1 - k));
          if (sw.age >= sw.maxAge) {
            scene.remove(sw.mesh);
            sw.mat.dispose();
            shockwaves.splice(i, 1);
          }
        }

        // Update Enemies & Telegraphed Counter-Fire (Token pool <= 2 simultaneous attackers)
        let activeAttackers = 0;
        enemies.forEach((e) => {
          if (e.attackWindup > 0) activeAttackers++;
        });

        enemies.forEach((e, idx) => {
          if (!e.state.active) {
            if (simTime >= e.state.respawnAt) {
              e.state.health = e.state.maxHealth;
              e.state.shield = e.state.maxShield;
              e.state.active = true;
              e.koTimer = 0;
              e.stunTimer = 0;
              e.group.visible = true;
              e.group.rotation.set(0, 0, 0);
              e.group.position.copy(e.basePos);
            }
            return;
          }

          if (e.koTimer > 0) {
            e.koTimer -= dt;
            e.group.rotation.x += dt * 4.5;
            e.group.position.y -= dt * 1.8;
            if (e.koTimer <= 0) {
              e.group.visible = false;
            }
            return;
          }

          if (e.stunTimer > 0) {
            e.stunTimer = Math.max(0, e.stunTimer - simDt);
          } else {
            // Walk grounded along real-world floor (y = 0) toward player camera from all directions
            tmpVec.set(camera.position.x - e.group.position.x, 0, camera.position.z - e.group.position.z);
            const distToPlayer = tmpVec.length();
            const moveSpd = e.speed + (wave - 1) * 0.06;
            if (distToPlayer > 1.85) {
              tmpVec.normalize();
              e.group.position.x += tmpVec.x * moveSpd * simDt;
              e.group.position.z += tmpVec.z * moveSpd * simDt;
            }
            e.group.position.y = 0; // feet locked to real ground plane
            e.group.lookAt(camera.position.x, 0, camera.position.z);

            const armL = e.group.getObjectByName('armL');
            const armR = e.group.getObjectByName('armR');
            const sway = Math.sin(simTime * (e.archetype === 'runner' ? 8.5 : 4.2) + e.phase) * 0.24;
            if (armL) armL.rotation.x = -Math.PI / 2.2 + sway;
            if (armR) armR.rotation.x = -Math.PI / 2.35 - sway;
          }

          e.shieldMesh.visible = e.state.shield > 0;
          e.shieldMat.opacity = 0.12 + (e.state.shield / e.state.maxShield) * 0.2;

          // Telegraphed Attack Windup -> Fire Enemy Bolt
          if (e.stunTimer <= 0) {
            if (e.attackWindup > 0) {
              e.attackWindup -= simDt;
              if (e.attackWindup <= 0) {
                e.attackCooldown = Math.max(1.8, 3.8 - wave * 0.25) + (idx % 3) * 0.7;
                tmpVec.copy(camera.position).sub(e.group.position).normalize();
                const boltGeo = new THREE.SphereGeometry(0.08, 8, 8);
                const boltMat = new THREE.MeshBasicMaterial({ color: 0xf87171 });
                sharedGeos.push(boltGeo);
                sharedMats.push(boltMat);
                const boltMesh = new THREE.Mesh(boltGeo, boltMat);
                boltMesh.position.copy(e.group.position);
                scene.add(boltMesh);
                enemyBolts.push({
                  mesh: boltMesh,
                  pos: boltMesh.position.clone(),
                  vel: tmpVec.clone().multiplyScalar(15),
                  life: 2.0,
                });
              }
            } else {
              e.attackCooldown -= simDt;
              if (e.attackCooldown <= 0 && activeAttackers < 2) {
                e.attackWindup = 0.55;
                activeAttackers++;
              }
            }
          }

          if (e.hitFlash > 0) {
            e.hitFlash -= dt;
            e.bodyMat.emissive.setHex(0xffffff);
            e.bodyMat.emissiveIntensity = 2.4;
          } else if (e.stunTimer > 0) {
            e.bodyMat.emissive.setHex(0x22d3ee);
            e.bodyMat.emissiveIntensity = 1.6;
          } else if (e.attackWindup > 0) {
            e.bodyMat.emissive.setHex(0xf97316);
            e.bodyMat.emissiveIntensity = 2.1;
          } else {
            e.bodyMat.emissive.setHex(0xef4444);
            e.bodyMat.emissiveIntensity = 0.75;
          }
        });

        // Update Enemy Laser Bolts -> Damage Player
        for (let i = enemyBolts.length - 1; i >= 0; i--) {
          const b = enemyBolts[i];
          b.life -= simDt;
          b.pos.addScaledVector(b.vel, simDt);
          b.mesh.position.copy(b.pos);
          if (b.pos.distanceTo(camera.position) < 1.15) {
            const dmgRes = applyPlayerDamage(playerHp, 26 + wave * 3);
            playerHp = dmgRes.hp;
            damageFlash = 0.85;
            cameraShakeTrauma = Math.min(1, cameraShakeTrauma + 0.35);
            weaponAudio.playPlayerHit();
            scene.remove(b.mesh);
            enemyBolts.splice(i, 1);
            if (dmgRes.defeated && netRef.current.status !== 'connected') {
              setGameState('gameover');
              isTriggerHeld = false;
              isAiming = false;
              syncHudNow();
              break;
            }
            if (dmgRes.defeated && netRef.current.status === 'connected') {
              playerHp = MAX_PLAYER_HP;
              showBanner('SHIELD RESTORED', 1.5);
            }
            continue;
          }
          if (b.life <= 0) {
            scene.remove(b.mesh);
            enemyBolts.splice(i, 1);
          }
        }

        // Age Floating World Damage Numbers
        for (let i = worldDmgs.length - 1; i >= 0; i--) {
          worldDmgs[i].age += dt;
          if (worldDmgs[i].age >= 0.85) {
            worldDmgs.splice(i, 1);
          }
        }

        vfx.update(dt);
        if (hitmarkerTimer > 0) hitmarkerTimer = Math.max(0, hitmarkerTimer - dt);
      }

      renderer.render(scene, camera);

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.08) {
        hudSyncAccum = 0;
        syncHudNow();
      }

      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      clearCustomFbx();
      remoteAvatars.forEach((ent) => ent.weaponAssembly?.dispose());
      remoteAvatars.clear();
      fpAssembly?.dispose();
      vfx.dispose();
      m4Bundle.dispose();
      textures.dispose();
      floorRingGeo.dispose();
      floorRingMat.dispose();
      sharedGeos.forEach((g) => g.dispose());
      sharedMats.forEach((m) => m.dispose());
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  // Sync network players list into 3D remote avatar pool
  useEffect(() => {
    rangeControlsRef.current?.syncRemotePlayers(net.players, net.myPlayerId);
  }, [net.players, net.myPlayerId]);

  const hpRatio = Math.max(0, Math.min(1, hud.playerHp / MAX_PLAYER_HP));
  const ammoSegments = 16;
  const filledSegments = Math.ceil((hud.ammo / Math.max(1, hud.maxAmmo)) * ammoSegments);
  const reserveMags = Math.max(0, Math.ceil(hud.reserve / Math.max(1, hud.maxAmmo)));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060A14] select-none">
      {/* Live Real-World AR Camera Video Feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          arCameraLive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Dedicated Isolated WebGL Mount */}
      <div
        ref={mountRef}
        data-testid="ar-range-canvas"
        className="absolute inset-0 w-full h-full cursor-crosshair touch-none select-none"
      />

      {/* Red Damage Vignette on Incoming Fire */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: `inset 0 0 110px rgba(239, 68, 68, ${Math.min(0.85, hud.damageFlash)})`,
          }}
        />
      )}

      {/* World-Projected Remote Players Callsign & HP Tags */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {hud.remoteTags.map((rt) => (
          <div
            key={rt.id}
            className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center gap-0.5"
            style={{ left: `${rt.xPct}%`, top: `${rt.yPct}%` }}
          >
            <div className="px-2 py-0.5 rounded bg-black/75 border border-white/20 text-[10px] font-semibold text-white whitespace-nowrap">
              <span style={{ color: rt.colorHex }}>●</span> {rt.name} · {rt.weapon}
            </div>
            <div className="w-14 h-1 rounded-full bg-black/70 overflow-hidden border border-white/20">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.max(0, Math.min(100, (rt.hp / rt.maxHp) * 100))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* World-Projected Floating Damage Numbers (42, 140, 63, 119) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {hud.damagePopups.map((d) => (
          <div
            key={d.id}
            className={`absolute -translate-x-1/2 -translate-y-1/2 font-display font-bold font-mono-tabular drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
              d.isCrit ? 'text-2xl text-amber-300' : 'text-xl text-white'
            }`}
            style={{
              left: `${d.xPct}%`,
              top: `${d.yPct}%`,
              opacity: d.alpha,
            }}
          >
            {d.value}
          </div>
        ))}
      </div>

      {/* Center Reticle, Hitmarker & Low-Ammo RELOAD Warning */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10">
        <div className="relative flex items-center justify-center">
          <svg
            width={hud.isAiming ? 44 : 34}
            height={hud.isAiming ? 44 : 34}
            viewBox="0 0 32 32"
            className="transition-transform duration-150"
          >
            <circle cx="16" cy="16" r="9.5" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
            <circle cx="16" cy="16" r="1.8" fill="#22D3EE" />
            <line x1="16" y1="2" x2="16" y2="6" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="16" y1="26" x2="16" y2="30" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="2" y1="16" x2="6" y2="16" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="26" y1="16" x2="30" y2="16" stroke="#ffffff" strokeWidth="1.5" />
          </svg>
          {hud.hitmarkerActive && (
            <svg width="30" height="30" viewBox="0 0 28 28" className="absolute">
              <line x1="4" y1="4" x2="10" y2="10" stroke={hud.hitShield ? '#22D3EE' : '#FFFFFF'} strokeWidth="2.4" />
              <line x1="24" y1="4" x2="18" y2="10" stroke={hud.hitShield ? '#22D3EE' : '#FFFFFF'} strokeWidth="2.4" />
              <line x1="4" y1="24" x2="10" y2="18" stroke={hud.hitShield ? '#22D3EE' : '#FFFFFF'} strokeWidth="2.4" />
              <line x1="24" y1="24" x2="18" y2="18" stroke={hud.hitShield ? '#22D3EE' : '#FFFFFF'} strokeWidth="2.4" />
            </svg>
          )}
          {(hud.ammo === 0 || hud.isReloading) && (
            <div className="absolute top-9 whitespace-nowrap text-xs font-bold tracking-widest text-red-400 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
              {hud.isReloading ? t.reloading : t.reloadWarn}
            </div>
          )}
        </div>
      </div>

      {/* Light Wars AR Perimeter HUD (ltr directional anchor matching combat video) */}
      <div dir="ltr" className="pointer-events-none absolute inset-0 z-20 flex justify-between p-3 sm:p-5">
        {/* LEFT COLUMN: Pause + Timer + Vertical HP + Left Radar + Bottom-Left Joystick / Gadgets / AIM */}
        <div className="flex flex-col justify-between items-start">
          {/* Top-Left: Pause, Timer & Vertical Health Gauge */}
          <div className="space-y-3">
            <div className="pointer-events-auto flex items-center gap-2.5">
              <button
                type="button"
                aria-label={t.pause}
                onClick={() => setGameState((s) => (s === 'playing' ? 'paused' : 'playing'))}
                className="w-10 h-10 rounded-full bg-black/55 border border-white/25 flex items-center justify-center text-white hover:border-cyan-400 transition-colors"
              >
                <Pause className="w-4 h-4" />
              </button>
              <div className="font-mono-tabular text-sm font-semibold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                {formatMatchTimer(hud.elapsedSec)}
              </div>
              <div className="text-xs font-mono-tabular text-cyan-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                W{hud.wave} · {hud.score}
                {net.status === 'connected' && net.roomId ? ` · ${net.roomId}` : ''}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="flex flex-col items-center gap-1">
                <span className="text-xs font-bold font-mono-tabular text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                  {hud.playerHp}
                </span>
                <div className="w-2 h-24 rounded-full bg-black/55 border border-white/20 overflow-hidden flex flex-col justify-end">
                  <div
                    className={`w-full transition-all duration-150 ${
                      hpRatio < 0.3 ? 'bg-red-500' : 'bg-white'
                    }`}
                    style={{ height: `${hpRatio * 100}%` }}
                  />
                </div>
              </div>

              {/* Left-Edge Vertical Tactical Radar Capsule */}
              <div
                aria-label="Tactical AR Radar"
                className="relative w-8 h-32 rounded-full bg-black/70 border border-white/25 overflow-hidden mt-3 shadow-lg"
              >
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-emerald-400" />
                {hud.radarBlips.map((b, i) => (
                  <div
                    key={i}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      b.kind === 'pickup'
                        ? 'w-2 h-2 bg-cyan-400'
                        : b.kind === 'player'
                          ? 'w-2 h-2 bg-amber-400'
                          : 'w-1.5 h-1.5 bg-red-400'
                    }`}
                    style={{
                      left: `${50 + b.x * 38}%`,
                      top: `${50 - b.y * 42}%`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Bottom-Left: Virtual Joystick + 3 Tactical Grenades + AIM Circle */}
          <div className="pointer-events-auto flex items-end gap-3">
            {/* Virtual Aim Joystick */}
            <div
              role="application"
              aria-label="Aim Joystick"
              className="relative w-20 h-20 rounded-full bg-black/35 border-2 border-cyan-300/65 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = e.currentTarget.getBoundingClientRect();
                const nx = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
                const ny = THREE.MathUtils.clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
                if (joystickKnobRef.current) {
                  joystickKnobRef.current.style.transform = `translate(${nx * 22}px, ${ny * 22}px)`;
                }
                rangeControlsRef.current?.setJoystickDelta(nx, ny);
              }}
              onPointerMove={(e) => {
                if (!e.buttons) return;
                const r = e.currentTarget.getBoundingClientRect();
                const nx = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
                const ny = THREE.MathUtils.clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
                if (joystickKnobRef.current) {
                  joystickKnobRef.current.style.transform = `translate(${nx * 22}px, ${ny * 22}px)`;
                }
                rangeControlsRef.current?.setJoystickDelta(nx, ny);
              }}
              onPointerUp={() => {
                if (joystickKnobRef.current) {
                  joystickKnobRef.current.style.transform = 'translate(0px, 0px)';
                }
                rangeControlsRef.current?.setJoystickDelta(0, 0);
              }}
            >
              <div
                ref={joystickKnobRef}
                className="w-8 h-8 rounded-full bg-cyan-300/35 border border-cyan-200 pointer-events-none"
              />
            </div>

            {/* AIM + 3 Throwable Gadgets Triangle Cluster */}
            <div className="flex flex-col items-start gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => rangeControlsRef.current?.throwGadget('frag')}
                  aria-label={`${t.fragLabel} [G]`}
                  className="relative w-11 h-11 rounded-full bg-black/55 border border-white/30 flex items-center justify-center text-orange-300 hover:border-orange-400 transition-colors"
                >
                  <Bomb className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border border-white/40 text-[10px] font-bold text-white flex items-center justify-center font-mono-tabular">
                    {hud.gadgets.frag}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => rangeControlsRef.current?.throwGadget('emp')}
                  aria-label={`${t.empLabel} [Q]`}
                  className="relative w-11 h-11 rounded-full bg-black/55 border border-white/30 flex items-center justify-center text-cyan-300 hover:border-cyan-400 transition-colors"
                >
                  <Zap className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border border-white/40 text-[10px] font-bold text-white flex items-center justify-center font-mono-tabular">
                    {hud.gadgets.emp}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => rangeControlsRef.current?.throwGadget('cryo')}
                  aria-label={`${t.cryoLabel} [E]`}
                  className="relative w-11 h-11 rounded-full bg-black/55 border border-white/30 flex items-center justify-center text-blue-300 hover:border-blue-400 transition-colors"
                >
                  <Snowflake className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-slate-900 border border-white/40 text-[10px] font-bold text-white flex items-center justify-center font-mono-tabular">
                    {hud.gadgets.cryo}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => rangeControlsRef.current?.toggleAim()}
                className={`w-16 h-16 rounded-full border-2 text-xs font-bold tracking-wider transition-colors ${
                  hud.isAiming
                    ? 'bg-cyan-500/35 border-cyan-300 text-white'
                    : 'bg-black/45 border-white/45 text-white hover:border-cyan-300'
                }`}
              >
                {t.aimBtn}
              </button>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: Event Banner */}
        <div className="flex flex-col items-center justify-start pt-1 gap-2">
          {hud.bannerText && (
            <div
              dir={lang === 'fa' ? 'rtl' : 'ltr'}
              className="px-4 py-1 rounded-full bg-black/70 border border-cyan-400/50 text-xs font-bold tracking-wider text-cyan-200 shadow-lg"
            >
              {hud.bannerText}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Flashlight/Camera/Exit + Vertical Segmented Ammo + Swap + Reload + FIRE */}
        <div className="flex flex-col justify-between items-end">
          {/* Top-Right Utility Circles */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              aria-label={t.multiplayer}
              onClick={() => setRoomModalOpen(true)}
              className={`relative h-10 px-3 rounded-full border flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                net.status === 'connected'
                  ? 'bg-cyan-500/25 border-cyan-300 text-cyan-200'
                  : 'bg-black/55 border-white/25 text-white hover:border-cyan-400'
              }`}
            >
              <Users className="w-4 h-4" />
              <span className="font-mono-tabular">
                {net.status === 'connected' ? Object.keys(net.players).length : t.multiplayer}
              </span>
            </button>
            <button
              type="button"
              aria-label={t.flashlight}
              onClick={() => setFlashlightOn((v) => !v)}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                flashlightOn
                  ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                  : 'bg-black/55 border-white/25 text-white hover:border-cyan-400'
              }`}
            >
              <Flashlight className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={t.gyroToggle}
              onClick={() => setGyroEnabled((v) => !v)}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                gyroEnabled
                  ? 'bg-cyan-500/25 border-cyan-300 text-cyan-200'
                  : 'bg-black/55 border-white/25 text-white hover:border-cyan-400'
              }`}
            >
              <Compass className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={t.arCameraOn}
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                arCameraLive
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-red-500/25 border-red-400 text-red-200'
              }`}
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={t.exitToArmory}
              onClick={onExitRange}
              className="w-10 h-10 rounded-full bg-black/55 border border-white/25 flex items-center justify-center text-white hover:border-red-400 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Right-Side Ammo Readout, Vertical Bullet Segments, Primary Cycler, Swap, Reload & FIRE */}
          <div className="pointer-events-auto flex flex-col items-end gap-3">
            <div className="flex items-center gap-3">
              {/* Weapon Cycler + Sidearm Swap + Reload Stack */}
              <div className="flex flex-col items-center gap-2">
                {unlockedWeapons.length > 1 && (
                  <button
                    type="button"
                    aria-label="Cycle Primary Weapon"
                    onClick={() => {
                      weaponAudio.playSwitch();
                      setUsingSidearm(false);
                      const idx = unlockedWeapons.indexOf(activeWeapon);
                      const nextW = unlockedWeapons[(idx + 1) % unlockedWeapons.length];
                      onSwitchWeapon(nextW);
                      rangeControlsRef.current?.notifyBanner(nextW);
                    }}
                    className="h-9 px-2.5 rounded-full bg-black/55 border border-cyan-400/50 text-[10px] font-bold text-cyan-200 hover:border-cyan-300 transition-colors"
                  >
                    {activeWeapon} ↻
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t.swapWeapon}
                  onClick={() => {
                    weaponAudio.playSwitch();
                    setUsingSidearm((v) => {
                      const next = !v;
                      rangeControlsRef.current?.notifyBanner(next ? 'PX-9 SIDEARM' : activeWeapon);
                      return next;
                    });
                  }}
                  className={`w-12 h-12 rounded-full border flex items-center justify-center text-[11px] font-bold transition-colors ${
                    hud.swapFlash
                      ? 'bg-blue-500/35 border-cyan-300 text-white'
                      : 'bg-black/55 border-white/30 text-slate-100 hover:border-cyan-400'
                  }`}
                >
                  {usingSidearm ? activeWeapon : 'PX-9'}
                </button>
                <button
                  type="button"
                  aria-label={t.reloadAction}
                  onClick={() => rangeControlsRef.current?.triggerReload()}
                  className="w-12 h-12 rounded-full bg-black/55 border border-white/30 flex items-center justify-center text-white hover:border-cyan-400 transition-colors"
                >
                  <RotateCw className={`w-5 h-5 ${hud.isReloading ? 'animate-spin text-cyan-300' : ''}`} />
                </button>
              </div>

              {/* Numeric Ammo + Vertical Segmented Bullet Bar */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="font-mono-tabular font-bold text-sm drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                  <span className={hud.ammo === 0 ? 'text-red-400 text-base' : 'text-white text-base'}>
                    {hud.ammo}
                  </span>
                  <span className="text-slate-300 text-xs">/{hud.maxAmmo}</span>
                </div>
                <div className="flex flex-col gap-0.5 p-1 rounded bg-black/45 border border-white/15">
                  {Array.from({ length: ammoSegments }).map((_, idx) => {
                    const segActive = ammoSegments - idx <= filledSegments;
                    return (
                      <div
                        key={idx}
                        className={`w-3.5 h-1 rounded-[1px] ${
                          segActive
                            ? hud.ammo <= Math.ceil(hud.maxAmmo * 0.25)
                              ? 'bg-red-400'
                              : 'bg-white'
                            : 'bg-white/20'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  ×{reserveMags}
                </div>
              </div>
            </div>

            {/* Primary FIRE Circular Thumb Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                rangeControlsRef.current?.setTriggerHeld(true);
              }}
              onPointerUp={() => rangeControlsRef.current?.setTriggerHeld(false)}
              onPointerLeave={() => rangeControlsRef.current?.setTriggerHeld(false)}
              onClick={() => rangeControlsRef.current?.triggerFireOnce()}
              className="w-20 h-20 rounded-full bg-black/50 border-2 border-white/60 active:scale-95 active:bg-cyan-500/35 active:border-cyan-300 text-white text-xs font-bold tracking-widest shadow-xl transition-transform"
            >
              {t.fireBtn}
            </button>
          </div>
        </div>
      </div>

      {/* MANDATORY REAL-WORLD AR CAMERA & SURFACE SCAN GATE (blocks fake 3D mode) */}
      {arStage !== 'playing' && (
        <div
          dir={lang === 'fa' ? 'rtl' : 'ltr'}
          className={`fixed inset-0 z-30 flex items-center justify-center p-5 ${
            arCameraLive ? 'bg-black/35 backdrop-blur-[1px]' : 'bg-[#060A14]/95'
          }`}
        >
          <div className="max-w-sm w-full bg-[#0B1221]/92 border border-cyan-500/40 rounded-2xl p-6 shadow-2xl space-y-5 text-center">
            {arStage === 'blocked' ? (
              <>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-red-500/15 border border-red-400/50 flex items-center justify-center text-red-300">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-display font-bold text-white">
                  {lang === 'fa' ? 'دوربین واقعی AR الزامی است' : 'Rear AR Camera Required'}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">{arBlockedReason}</p>
                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setCameraRetryNonce((n) => n + 1)}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors"
                  >
                    {lang === 'fa' ? 'تلاش مجدد برای فعال‌سازی دوربین پشت' : 'Retry Rear Camera'}
                  </button>
                  <button
                    type="button"
                    onClick={onExitRange}
                    className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition-colors"
                  >
                    {lang === 'fa' ? 'بازگشت (یا دانلود پروژه Unity 6 ARCore)' : 'Back (or Download Unity 6 ARCore Pack)'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mx-auto w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center text-cyan-300">
                  {arStage === 'ready' ? (
                    <Crosshair className="w-8 h-8 text-emerald-300" />
                  ) : (
                    <ScanLine className="w-8 h-8 animate-pulse" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-display font-bold text-white">
                    {arStage === 'permission'
                      ? lang === 'fa'
                        ? 'درخواست مجوز دوربین پشت...'
                        : 'Requesting Rear Camera...'
                      : arStage === 'scanning'
                        ? lang === 'fa'
                          ? 'اسکن محیط واقعی...'
                          : 'Scanning Real Environment...'
                        : lang === 'fa'
                          ? 'محیط واقعی آماده نبرد AR است'
                          : 'Real-World AR Ready'}
                  </h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {arStage === 'scanning'
                      ? lang === 'fa'
                        ? 'گوشی را آرام در اطراف حرکت دهید تا سطح زمین شناسایی و موقعیت زامبی‌ها تثبیت شود.'
                        : 'Move your phone slowly to scan the floor plane and anchor zombies in real space.'
                      : arStage === 'ready'
                        ? lang === 'fa'
                          ? 'دوربین پشت فعال است. زامبی‌ها و باس روی فضای واقعی ظاهر می‌شوند.'
                          : 'Rear camera locked. Zombies and boss are anchored to your environment.'
                        : lang === 'fa'
                          ? 'لطفاً دسترسی دوربین را تأیید کنید.'
                          : 'Please grant camera access to enter AR battle.'}
                  </p>
                </div>

                {arStage === 'scanning' && (
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-150"
                      style={{ width: `${scanProgress}%` }}
                    />
                  </div>
                )}

                <div className="flex items-center justify-center gap-3 text-[11px] text-slate-400">
                  <span className={arCameraLive ? 'text-emerald-300' : 'text-slate-500'}>
                    ● {lang === 'fa' ? 'دوربین پشت' : 'Rear Cam'}
                  </span>
                  <span className={webxrArSupported ? 'text-cyan-300' : 'text-slate-400'}>
                    ● {webxrArSupported ? 'WebXR AR' : lang === 'fa' ? 'دوربین زنده + ژیروسکوپ' : 'Live Cam + Gyro'}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={arStage !== 'ready'}
                    onClick={handleStartArMatch}
                    className={`w-full py-2.5 rounded-xl font-bold text-sm transition-colors ${
                      arStage === 'ready'
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {lang === 'fa' ? 'شروع نبرد AR' : 'Start AR Battle'}
                  </button>
                  <button
                    type="button"
                    onClick={onExitRange}
                    className="w-full py-2 rounded-xl text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    {t.exitToArmory}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Pause & Game Over Modal */}
      {arStage === 'playing' && gameState !== 'playing' && (
        <div className="fixed inset-0 z-30 bg-[#060A14]/85 flex items-center justify-center p-4">
          <div className="bg-[#0B1221] border border-cyan-500/35 rounded-xl p-6 max-w-sm w-full space-y-5 shadow-2xl">
            <h2 className="text-xl font-display font-bold text-white">
              {gameState === 'gameover' ? t.gameOverTitle : t.pause}
            </h2>
            <div className="grid grid-cols-3 gap-3 text-center bg-slate-900/80 rounded-lg p-3 border border-slate-800">
              <div>
                <div className="text-[11px] text-slate-400">{t.score}</div>
                <div className="text-lg font-bold font-mono-tabular text-cyan-300">{hud.score}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t.hits}</div>
                <div className="text-lg font-bold font-mono-tabular text-white">{hud.hits}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t.eliminations}</div>
                <div className="text-lg font-bold font-mono-tabular text-blue-400">{hud.eliminations}</div>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              {gameState === 'paused' ? (
                <button
                  type="button"
                  onClick={() => setGameState('playing')}
                  className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors"
                >
                  {t.resume}
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={() => rangeControlsRef.current?.resetBattle()}
                  className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors"
                >
                  {t.tryAgain}
                </button>
              )}
              <button
                type="button"
                onClick={() => rangeControlsRef.current?.resetBattle()}
                className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors"
              >
                {t.restart}
              </button>
              <button
                type="button"
                onClick={onExitRange}
                className="w-full py-2.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-300 font-medium text-sm transition-colors"
              >
                {t.exitToArmory}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Multiplayer Mobile AR Room Modal */}
      {roomModalOpen && (
        <div
          dir={lang === 'fa' ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-40 bg-[#060A14]/85 flex items-center justify-center p-4"
        >
          <div className="bg-[#0B1221] border border-cyan-500/40 rounded-xl p-5 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-cyan-300" />
                <span>{t.multiplayer}</span>
              </h2>
              <button
                type="button"
                aria-label="Close multiplayer modal"
                onClick={() => setRoomModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-400">{t.playerName}</span>
                <input
                  type="text"
                  value={net.callsign}
                  maxLength={18}
                  onChange={(e) => net.setCallsign(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#060A14] border border-slate-700 text-white focus:border-cyan-400 outline-none"
                />
              </label>

              <div className="flex items-end gap-2">
                <label className="flex-1 space-y-1">
                  <span className="text-slate-400">{t.roomCode}</span>
                  <input
                    dir="ltr"
                    type="text"
                    value={net.roomId ?? roomInput}
                    maxLength={12}
                    onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-lg bg-[#060A14] border border-slate-700 text-cyan-200 font-mono uppercase focus:border-cyan-400 outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    net.connectToRoom(roomInput, net.callsign);
                    setRoomModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                >
                  {t.joinRoom}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    net.createNewRoom(net.callsign);
                    setRoomModalOpen(false);
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 font-semibold"
                >
                  {t.createRoom}
                </button>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>{lang === 'fa' ? 'حداکثر ۴ بازیکن در فضای مشترک AR' : 'Max 4 players · Shared AR Anchor'}</span>
                <span className={arOriginCalibrated ? 'text-emerald-300' : 'text-amber-300'}>
                  {arOriginCalibrated
                    ? lang === 'fa' ? 'هم‌تراز ✓' : 'Aligned ✓'
                    : lang === 'fa' ? 'نیازمند هم‌ترازی' : 'Needs Calibration'}
                </span>
              </div>
              {net.roomError && (
                <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-400/50 text-red-200 text-xs">
                  {lang === 'fa'
                    ? 'ظرفیت اتاق تکمیل است (حداکثر ۴ بازیکن).'
                    : 'Room is full (maximum 4 players).'}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setArOriginCalibrated(true);
                  if (net.status === 'connected') net.sendAnchorLabel('LANDMARK_OK');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/50 hover:bg-cyan-500/25 text-cyan-200 text-xs font-semibold transition-colors"
              >
                <Anchor className="w-3.5 h-3.5" />
                <span>
                  {lang === 'fa'
                    ? 'تثبیت نقطه مشترک AR در این جهت'
                    : 'Calibrate Shared AR Origin Here'}
                </span>
              </button>
            </div>

            {net.status !== 'connected' && (
              <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
                <div className="text-slate-400">{t.activeRooms}</div>
                {activeRooms.length === 0 ? (
                  <div className="px-3 py-2 rounded-lg bg-[#060A14] border border-slate-800 text-slate-500">
                    {t.noActiveRooms}
                  </div>
                ) : (
                  <div className="max-h-28 overflow-y-auto space-y-1.5">
                    {activeRooms.map((rm) => (
                      <button
                        key={rm.roomId}
                        type="button"
                        onClick={() => {
                          setRoomInput(rm.roomId);
                          net.connectToRoom(rm.roomId, net.callsign);
                          setRoomModalOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#060A14] border border-slate-800 hover:border-cyan-400/60 text-white transition-colors"
                      >
                        <span dir="ltr" className="font-mono text-cyan-200">{rm.roomId}</span>
                        <span className="text-slate-400">
                          {rm.playerCount}/4 {t.playersOnline}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {net.status === 'connected' && net.roomId && (
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-emerald-300 font-semibold">
                    {t.connected}: <span dir="ltr" className="font-mono">{net.roomId}</span> ({Object.keys(net.players).length}/4)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const shareUrl = `${window.location.origin}/?autostart=1&room=${net.roomId}`;
                      navigator.clipboard?.writeText(shareUrl).then(() => {
                        setInviteCopied(true);
                        setTimeout(() => setInviteCopied(false), 1800);
                      }).catch(() => {});
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/30"
                  >
                    {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{inviteCopied ? t.inviteCopied : t.copyInvite}</span>
                  </button>
                </div>

                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {Object.values(net.players).map((pl) => (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#060A14] border border-slate-800 text-xs"
                    >
                      <span className="font-medium text-white flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pl.colorHex }} />
                        {pl.name} {pl.id === net.myPlayerId ? '★' : ''}
                      </span>
                      <span dir="ltr" className="font-mono text-slate-300">
                        {pl.weapon} · {pl.hp}HP · {pl.kills}/{pl.deaths}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    net.leaveRoom();
                    setRoomModalOpen(false);
                  }}
                  className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium"
                >
                  {t.leaveRoom}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
