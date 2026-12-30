import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LaserColorMode, LodLevel, WeaponSkin, WeaponType } from '../weapons/types';
import { WEAPONS } from '../weapons/weaponDatabase';
import { createProceduralTextureSet } from '../three/proceduralTextures';
import {
  createM4TextureBundle,
  LoadedM4FbxResult,
  loadPublicM4Fbx,
  parseM4FbxArrayBuffer,
} from '../three/m4Assets';
import { buildWeaponAssembly, WeaponAssembly } from '../three/weaponBuilder';
import { LaserVfxPool } from '../three/laserVfx';
import { applyStudioEnvironment, createStudioRenderer, scheduleAfterDraw } from '../three/softwareGl';

export interface ArmoryActionSignal {
  type: 'fire' | 'reload' | 'inspect';
  nonce: number;
}

interface ArmoryViewportProps {
  weaponId: WeaponType;
  skin: WeaponSkin;
  laserMode: LaserColorMode;
  lodLevel: LodLevel;
  explodeFactor: number;
  heatNormalized: number;
  actionSignal: ArmoryActionSignal | null;
  customM4FbxBuffer?: ArrayBuffer | null;
  onM4FbxReport?: (info: { source: 'public' | 'local' | 'bundle'; unknownMeshes: string[] }) => void;
}

export function ArmoryViewport({
  weaponId,
  skin,
  laserMode,
  lodLevel,
  explodeFactor,
  heatNormalized,
  actionSignal,
  customM4FbxBuffer = null,
  onM4FbxReport,
}: ArmoryViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    weaponId,
    skin,
    laserMode,
    lodLevel,
    explodeFactor,
    heatNormalized,
    customM4FbxBuffer,
    onM4FbxReport,
  });
  stateRef.current = {
    weaponId,
    skin,
    laserMode,
    lodLevel,
    explodeFactor,
    heatNormalized,
    customM4FbxBuffer,
    onM4FbxReport,
  };

  const runtimeRef = useRef<{
    rebuildWeapon: () => void;
    updateSkin: () => void;
    triggerAction: (sig: ArmoryActionSignal) => void;
    requestRender: () => void;
  } | null>(null);

  // Sync weapon / LOD / custom M4.fbx changes
  useEffect(() => {
    runtimeRef.current?.rebuildWeapon();
  }, [weaponId, lodLevel, customM4FbxBuffer]);

  // Sync skin / laser color changes
  useEffect(() => {
    runtimeRef.current?.updateSkin();
  }, [skin, laserMode]);

  // Sync explode / heat changes
  useEffect(() => {
    runtimeRef.current?.requestRender();
  }, [explodeFactor, heatNormalized]);

  // Trigger Fire / Reload / Inspect animations
  useEffect(() => {
    if (actionSignal) {
      runtimeRef.current?.triggerAction(actionSignal);
    }
  }, [actionSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { renderer, isSoftwareGl } = createStudioRenderer(false);
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a14);
    scene.fog = new THREE.FogExp2(0x060a14, 0.14);

    const envTex = applyStudioEnvironment(scene, renderer);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 50);
    camera.position.set(0.54, 0.28, 1.48);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 0.55;
    controls.maxDistance = 2.6;
    controls.target.set(0.14, 0.01, 0);
    controls.update();

    // 3-Point Studio Lighting Rig (matching crisp dark metallic rim-lit reference)
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x090f1d, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.35);
    keyLight.position.set(2.1, 3.2, 2.6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.9);
    rimLight.position.set(-2.6, 1.5, -2.2);
    scene.add(rimLight);

    const topEdgeLight = new THREE.DirectionalLight(0xe2e8f0, 0.55);
    topEdgeLight.position.set(0.2, 3.8, -1.8);
    scene.add(topEdgeLight);

    const textures = createProceduralTextureSet(renderer.capabilities.getMaxAnisotropy());
    const vfx = new LaserVfxPool(scene);
    let m4Bundle: ReturnType<typeof createM4TextureBundle> | null = null;
    let disposed = false;

    // Tactical Pedestal & Contact Shadow
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0.1, -0.34, 0);
    scene.add(pedestalGroup);

    const ringGeo = new THREE.RingGeometry(0.46, 0.485, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    pedestalGroup.add(ringMesh);

    const innerDiscGeo = new THREE.CircleGeometry(0.46, 48);
    innerDiscGeo.rotateX(-Math.PI / 2);
    const innerDiscMat = new THREE.MeshStandardMaterial({
      color: 0x0b1221,
      metalness: 0.65,
      roughness: 0.35,
    });
    const innerDisc = new THREE.Mesh(innerDiscGeo, innerDiscMat);
    innerDisc.position.y = -0.005;
    innerDisc.receiveShadow = true;
    pedestalGroup.add(innerDisc);

    const shadowGeo = new THREE.PlaneGeometry(1.1, 0.7);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.004;
    pedestalGroup.add(shadowPlane);

    // Floor Grid below Pedestal
    const gridGeo = new THREE.PlaneGeometry(18, 18);
    gridGeo.rotateX(-Math.PI / 2);
    const gridMat = new THREE.MeshStandardMaterial({
      map: textures.arenaGrid,
      roughness: 0.85,
      metalness: 0.1,
    });
    const gridFloor = new THREE.Mesh(gridGeo, gridMat);
    gridFloor.position.y = -0.36;
    scene.add(gridFloor);

    // Weapon Pivot & Animation State
    const weaponPivot = new THREE.Group();
    scene.add(weaponPivot);
    let assembly: WeaponAssembly | null = null;
    let customFbx: LoadedM4FbxResult | null = null;
    let currentExplode = 0;
    let recoilOffset = 0;
    let boltKick = 0;
    let reloadTimer = 0;
    let reloadDuration = 1.5;
    let inspectTimer = 0;
    const muzzleWorld = new THREE.Vector3();
    const beamTarget = new THREE.Vector3();
    const forwardVec = new THREE.Vector3();

    const clearCustomFbx = () => {
      if (customFbx) {
        weaponPivot.remove(customFbx.group);
        customFbx.dispose();
        customFbx = null;
      }
    };

    const rebuildWeapon = () => {
      if (assembly) {
        weaponPivot.remove(assembly.root);
        assembly.dispose();
        assembly = null;
      }
      clearCustomFbx();

      // Cancel any in-flight animations from the previous weapon
      recoilOffset = 0;
      boltKick = 0;
      reloadTimer = 0;
      inspectTimer = 0;
      weaponPivot.position.set(0, 0, 0);
      weaponPivot.rotation.set(0, 0, 0);

      const s = stateRef.current;
      currentExplode = s.explodeFactor;
      assembly = buildWeaponAssembly(
        s.weaponId,
        s.skin,
        s.laserMode,
        textures,
        s.lodLevel,
        isSoftwareGl,
        m4Bundle ?? undefined,
        false,
      );
      weaponPivot.add(assembly.root);
      assembly.applyExplode(s.explodeFactor);

      // If M4 is active and an external M4.fbx buffer or /models/m4/M4.fbx is provided, load & wrap it cleanly
      if (s.weaponId === 'M4' && m4Bundle) {
        if (s.customM4FbxBuffer) {
          try {
            customFbx = parseM4FbxArrayBuffer(s.customM4FbxBuffer, m4Bundle, isSoftwareGl);
            weaponPivot.remove(assembly.root);
            weaponPivot.add(customFbx.group);
            s.onM4FbxReport?.({ source: 'local', unknownMeshes: customFbx.unknownMeshes });
          } catch (err) {
            console.error('Failed to parse local M4.fbx:', err);
          }
        } else {
          loadPublicM4Fbx(m4Bundle, isSoftwareGl).then((res) => {
            if (disposed) {
              res?.dispose();
              return;
            }
            if (res && stateRef.current.weaponId === 'M4' && !stateRef.current.customM4FbxBuffer) {
              clearCustomFbx();
              if (assembly) weaponPivot.remove(assembly.root);
              customFbx = res;
              weaponPivot.add(customFbx.group);
              stateRef.current.onM4FbxReport?.({ source: 'public', unknownMeshes: res.unknownMeshes });
              requestRender();
            } else {
              res?.dispose();
            }
          });
        }
      }

      requestRender();
    };

    const updateSkin = () => {
      const s = stateRef.current;
      assembly?.applySkin(s.skin, s.laserMode);
      requestRender();
    };

    const triggerAction = (sig: ArmoryActionSignal) => {
      const cfg = WEAPONS[stateRef.current.weaponId];
      if (sig.type === 'fire' && (customFbx || assembly)) {
        recoilOffset = cfg.recoilKick * 1.4;
        boltKick = 1.0;
        weaponPivot.updateMatrixWorld(true);
        const activeMuzzle = customFbx ? customFbx.muzzlePoint : assembly!.muzzlePoint;
        activeMuzzle.getWorldPosition(muzzleWorld);
        forwardVec.set(1, 0, 0).applyQuaternion(weaponPivot.quaternion).normalize();
        beamTarget.copy(muzzleWorld).addScaledVector(forwardVec, 4.5);
        vfx.spawnBeam(
          muzzleWorld,
          beamTarget,
          stateRef.current.laserMode,
          cfg.id === 'Sniper' ? 1.5 : 1.0,
          activeMuzzle,
        );
        vfx.spawnImpactSparks(beamTarget, stateRef.current.laserMode, 6);
        startContinuousTick();
      } else if (sig.type === 'reload') {
        reloadDuration = cfg.reloadTime;
        reloadTimer = reloadDuration;
        startContinuousTick();
      } else if (sig.type === 'inspect') {
        inspectTimer = 1.6;
        startContinuousTick();
      }
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let activeMotion = false;
    let lastTime = performance.now();

    const stepAndRender = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      let needsAnotherFrame = false;

      if (assembly) {
        if (Math.abs(currentExplode - s.explodeFactor) > 0.002) {
          currentExplode = THREE.MathUtils.damp(currentExplode, s.explodeFactor, 10, dt);
          assembly.applyExplode(currentExplode);
          needsAnotherFrame = true;
        }
        assembly.setHeatGlow(s.heatNormalized);

        if (recoilOffset > 0.001) {
          recoilOffset = THREE.MathUtils.damp(recoilOffset, 0, 18, dt);
          needsAnotherFrame = true;
        } else {
          recoilOffset = 0;
        }

        if (boltKick > 0.001) {
          boltKick = THREE.MathUtils.damp(boltKick, 0, 16, dt);
          assembly.setBoltKick(boltKick);
          needsAnotherFrame = true;
        } else {
          assembly.setBoltKick(0);
        }

        if (reloadTimer > 0) {
          reloadTimer = Math.max(0, reloadTimer - dt);
          const prog = 1 - reloadTimer / reloadDuration;
          assembly.setReloadProgress(prog);
          customFbx?.setReloadProgress(prog);
          needsAnotherFrame = true;
        } else {
          assembly.setReloadProgress(0);
          customFbx?.setReloadProgress(0);
        }

        if (inspectTimer > 0) {
          inspectTimer = Math.max(0, inspectTimer - dt);
          const p = 1 - inspectTimer / 1.6;
          weaponPivot.rotation.y = Math.sin(p * Math.PI * 2) * 0.45;
          weaponPivot.rotation.x = Math.sin(p * Math.PI) * 0.25;
          needsAnotherFrame = true;
        } else {
          weaponPivot.rotation.y = THREE.MathUtils.damp(weaponPivot.rotation.y, 0, 8, dt);
          weaponPivot.rotation.x = THREE.MathUtils.damp(weaponPivot.rotation.x, 0, 8, dt);
        }

        weaponPivot.position.x = -recoilOffset;
        weaponPivot.rotation.z = recoilOffset * 1.4;
      }

      vfx.update(dt);
      if (vfx['activeBeams']?.length > 0 || vfx['activeParticles']?.length > 0) {
        needsAnotherFrame = true;
      }

      controls.update();
      renderer.render(scene, camera);
      activeMotion = needsAnotherFrame;
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        stepAndRender();
        const done = () => {
          renderBusy = false;
          if (renderDirty || activeMotion) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          scheduleAfterDraw(renderer, done, (id: number) => {
            frameId = id;
          });
        } else {
          done();
        }
      });
    };

    const startContinuousTick = () => {
      activeMotion = true;
      lastTime = performance.now();
      requestRender();
    };

    runtimeRef.current = {
      rebuildWeapon,
      updateSkin,
      triggerAction,
      requestRender,
    };

    m4Bundle = createM4TextureBundle(renderer.capabilities.getMaxAnisotropy(), requestRender);
    rebuildWeapon();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('change', onControlChange);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      clearCustomFbx();
      assembly?.dispose();
      vfx.dispose();
      m4Bundle?.dispose();
      textures.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      innerDiscGeo.dispose();
      innerDiscMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      envTex.dispose();
      renderer.dispose();
      runtimeRef.current = null;
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="armory-webgl-canvas"
      className="w-full h-full relative select-none cursor-grab active:cursor-grabbing"
    />
  );
}
