import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createProceduralTextureSet } from '../three/proceduralTextures';
import { createM4TextureBundle, LoadedM4FbxResult, loadPublicM4Fbx } from '../three/m4Assets';
import { buildWeaponAssembly, WeaponAssembly } from '../three/weaponBuilder';
import { applyStudioEnvironment, createStudioRenderer, scheduleAfterDraw } from '../three/softwareGl';
import { WEAPONS } from '../weapons/weaponDatabase';

interface M4WeaponViewerProps {
  mode?: 'preview' | 'firstPerson';
  className?: string;
}

/**
 * TypeScript/Vite-compatible M4 viewer adapted from M4WeaponViewer.jsx:
 * - Attempts to load /models/m4/M4.fbx + /models/m4/textures/*.png when present.
 * - Falls back seamlessly to the M4 PBR assembly textured with M4_D/N, Glove_D/N,
 *   Hand_D/N, and Bullet5.56x45mm_D/N textures with zero 404 console errors.
 * - Attaches weapon directly to camera in firstPerson mode and disables OrbitControls.
 */
export default function M4WeaponViewer({ mode = 'preview', className = '' }: M4WeaponViewerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const { renderer, isSoftwareGl } = createStudioRenderer(mode === 'firstPerson');
    const scene = new THREE.Scene();
    scene.background = mode === 'preview' ? new THREE.Color('#060a14') : null;
    const envTex = applyStudioEnvironment(scene, renderer);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 500);
    camera.position.set(0.45, 0.25, 1.25);

    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xc9e7ff, 0x263044, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x35bfff, 1.4);
    rim.position.set(-4, 2, -3);
    scene.add(rim);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.enabled = mode === 'preview';

    const proceduralTextures = createProceduralTextureSet(renderer.capabilities.getMaxAnisotropy());
    let disposed = false;
    let frameId = 0;
    let fbxResult: LoadedM4FbxResult | null = null;
    let fallbackAssembly: WeaponAssembly | null = null;

    const resize = () => {
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const renderOnce = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
    };

    const m4Bundle = createM4TextureBundle(renderer.capabilities.getMaxAnisotropy(), renderOnce);

    const m4Cfg = WEAPONS.M4;
    fallbackAssembly = buildWeaponAssembly(
      'M4',
      m4Cfg.skins[0],
      'blue',
      proceduralTextures,
      'LOD0',
      isSoftwareGl,
      m4Bundle,
      mode === 'firstPerson',
    );

    if (mode === 'firstPerson') {
      fallbackAssembly.root.position.set(0.24, -0.22, -0.44);
      fallbackAssembly.root.rotation.set(0, Math.PI / 2, 0);
      fallbackAssembly.root.scale.setScalar(0.75);
      camera.add(fallbackAssembly.root);
      scene.add(camera);
    } else {
      scene.add(fallbackAssembly.root);
      controls.target.set(0.1, 0, 0);
      controls.update();
    }

    loadPublicM4Fbx(m4Bundle, isSoftwareGl).then((res) => {
      if (disposed || !res) {
        res?.dispose();
        return;
      }
      fbxResult = res;
      if (fallbackAssembly) {
        if (mode === 'firstPerson') camera.remove(fallbackAssembly.root);
        else scene.remove(fallbackAssembly.root);
        fallbackAssembly.dispose();
        fallbackAssembly = null;
      }
      if (mode === 'firstPerson') {
        res.group.position.set(0.24, -0.22, -0.44);
        res.group.rotation.y = Math.PI / 2;
        res.group.scale.setScalar(0.75);
        camera.add(res.group);
      } else {
        scene.add(res.group);
      }
      renderOnce();
    });

    const tick = () => {
      if (disposed) return;
      renderOnce();
      if (mode === 'preview' && !controls.enabled) return;
      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      observer.disconnect();
      controls.dispose();
      fbxResult?.dispose();
      fallbackAssembly?.dispose();
      m4Bundle.dispose();
      proceduralTextures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [mode]);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{ width: '100%', height: '420px', overflow: 'hidden', borderRadius: '16px' }}
      aria-label="NOOR WAR M4 3D weapon viewer"
    />
  );
}
