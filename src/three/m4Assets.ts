import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import {
  classifyM4FbxMeshName,
  computeBarrelTipFromPoints,
  isMagMeshName,
  M4MeshCategory,
  selectHiddenRearMagIndices,
} from './m4ReloadLogic';

export interface M4TextureBundle {
  // Raw uncropped FBX textures (flipY = false)
  fbxMaps: {
    m4Color: THREE.Texture;
    m4Normal: THREE.Texture;
    gloveColor: THREE.Texture;
    gloveNormal: THREE.Texture;
    gloveSpecular: THREE.Texture;
    handColor: THREE.Texture;
    handNormal: THREE.Texture;
    handSpecular: THREE.Texture;
    bulletColor: THREE.Texture;
    bulletNormal: THREE.Texture;
  };
  // Clean UV-safe swatches derived from the exact attached bundle images
  swatchMaps: {
    m4MetalColor: THREE.CanvasTexture;
    m4MetalNormal: THREE.CanvasTexture;
    gloveLeatherColor: THREE.CanvasTexture;
    gloveLeatherNormal: THREE.CanvasTexture;
    handSkinColor: THREE.CanvasTexture;
    handSkinNormal: THREE.CanvasTexture;
    bulletBrassColor: THREE.CanvasTexture;
    bulletCopperColor: THREE.CanvasTexture;
    bulletHeadstampColor: THREE.CanvasTexture;
  };
  dispose: () => void;
}

export interface FbxMeshReportItem {
  meshName: string;
  materialName: string;
  category: M4MeshCategory;
}

export interface LoadedM4FbxResult {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
  report: FbxMeshReportItem[];
  unknownMeshes: string[];
  setReloadProgress: (progress: number) => void;
  dispose: () => void;
}

const TEX_BASE = '/models/m4/textures/';

function makeCanvasTex(size = 256, isColor = true, maxAniso = 1): [HTMLCanvasElement, CanvasRenderingContext2D, THREE.CanvasTexture] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return [canvas, ctx, tex];
}

function drawCroppedRegion(
  img: HTMLImageElement,
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  sxFrac: number,
  syFrac: number,
  swFrac: number,
  shFrac: number,
  brighten = 1,
) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return;
  const sx = Math.floor(w * sxFrac);
  const sy = Math.floor(h * syFrac);
  const sw = Math.max(8, Math.floor(w * swFrac));
  const sh = Math.max(8, Math.floor(h * shFrac));
  ctx.save();
  if (brighten !== 1) {
    ctx.filter = `brightness(${brighten})`;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  tex.needsUpdate = true;
}

export function createM4TextureBundle(
  maxAnisotropy: number,
  onTextureUpdated?: () => void,
): M4TextureBundle {
  const loader = new THREE.TextureLoader();
  const safeAniso = Math.max(1, maxAnisotropy);

  // Neutral fallback fills before async PNGs finish loading
  const [, m4ColCtx, m4MetalColor] = makeCanvasTex(256, true, safeAniso);
  m4ColCtx.fillStyle = '#3c434d';
  m4ColCtx.fillRect(0, 0, 256, 256);

  const [, m4NormCtx, m4MetalNormal] = makeCanvasTex(256, false, safeAniso);
  m4NormCtx.fillStyle = '#8080ff';
  m4NormCtx.fillRect(0, 0, 256, 256);

  const [, glvColCtx, gloveLeatherColor] = makeCanvasTex(256, true, safeAniso);
  glvColCtx.fillStyle = '#3b3c36';
  glvColCtx.fillRect(0, 0, 256, 256);

  const [, glvNormCtx, gloveLeatherNormal] = makeCanvasTex(256, false, safeAniso);
  glvNormCtx.fillStyle = '#8080ff';
  glvNormCtx.fillRect(0, 0, 256, 256);

  const [, hndColCtx, handSkinColor] = makeCanvasTex(256, true, safeAniso);
  hndColCtx.fillStyle = '#c4967d';
  hndColCtx.fillRect(0, 0, 256, 256);

  const [, hndNormCtx, handSkinNormal] = makeCanvasTex(256, false, safeAniso);
  hndNormCtx.fillStyle = '#8080ff';
  hndNormCtx.fillRect(0, 0, 256, 256);

  const [, brsCtx, bulletBrassColor] = makeCanvasTex(256, true, safeAniso);
  brsCtx.fillStyle = '#c2aa4d';
  brsCtx.fillRect(0, 0, 256, 256);

  const [, copCtx, bulletCopperColor] = makeCanvasTex(256, true, safeAniso);
  copCtx.fillStyle = '#b77456';
  copCtx.fillRect(0, 0, 256, 256);

  const [, hdsCtx, bulletHeadstampColor] = makeCanvasTex(256, true, safeAniso);
  hdsCtx.fillStyle = '#c5ae58';
  hdsCtx.fillRect(0, 0, 256, 256);

  const loadRaw = (file: string, isColor: boolean, onImg?: (img: HTMLImageElement) => void) => {
    const tex = loader.load(
      `${TEX_BASE}${file}`,
      (loaded) => {
        if (loaded.image && onImg) {
          onImg(loaded.image as HTMLImageElement);
        }
        onTextureUpdated?.();
      },
      undefined,
      () => {
        // Ignore if file missing in test env
      },
    );
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = safeAniso;
    return tex;
  };

  const fbxMaps = {
    // Clean anodized matte receiver section from M4_D / M4_N
    m4Color: loadRaw('M4_D.png', true, (img) => {
      drawCroppedRegion(img, m4ColCtx, m4MetalColor, 0.46, 0.69, 0.07, 0.07, 1.55);
    }),
    m4Normal: loadRaw('M4_N.png', false, (img) => {
      drawCroppedRegion(img, m4NormCtx, m4MetalNormal, 0.46, 0.69, 0.07, 0.07, 1.0);
    }),
    // Olive-charcoal armored ballistic weave region of Glove_D / Glove_N (zero white background)
    gloveColor: loadRaw('Glove_D.png', true, (img) => {
      drawCroppedRegion(img, glvColCtx, gloveLeatherColor, 0.41, 0.18, 0.17, 0.24, 1.25);
    }),
    gloveNormal: loadRaw('Glove_N.png', false, (img) => {
      drawCroppedRegion(img, glvNormCtx, gloveLeatherNormal, 0.41, 0.18, 0.17, 0.24, 1.0);
    }),
    gloveSpecular: loadRaw('Glove_Specular.png', false),
    // Realistic natural tanned skin region from Hand_D / Hand_N
    handColor: loadRaw('Hand_D.jpg', true, (img) => {
      drawCroppedRegion(img, hndColCtx, handSkinColor, 0.64, 0.24, 0.16, 0.14, 0.92);
    }),
    handNormal: loadRaw('Hand_N.png', false, (img) => {
      drawCroppedRegion(img, hndNormCtx, handSkinNormal, 0.64, 0.24, 0.16, 0.14, 1.0);
    }),
    handSpecular: loadRaw('Hand_Specular.png', false),
    // Brass casing + copper projectile + "5.56 X 45" headstamp from Bullet5.56x45mm_D
    bulletColor: loadRaw('Bullet5.56x45mm_D.png', true, (img) => {
      drawCroppedRegion(img, brsCtx, bulletBrassColor, 0.2, 0.08, 0.6, 0.42, 1.15);
      drawCroppedRegion(img, copCtx, bulletCopperColor, 0.04, 0.64, 0.34, 0.3, 1.1);
      drawCroppedRegion(img, hdsCtx, bulletHeadstampColor, 0.41, 0.6, 0.34, 0.34, 1.1);
    }),
    bulletNormal: loadRaw('Bullet5.56x45mm_N.png', false),
  };

  const swatchMaps = {
    m4MetalColor,
    m4MetalNormal,
    gloveLeatherColor,
    gloveLeatherNormal,
    handSkinColor,
    handSkinNormal,
    bulletBrassColor,
    bulletCopperColor,
    bulletHeadstampColor,
  };

  return {
    fbxMaps,
    swatchMaps,
    dispose: () => {
      Object.values(fbxMaps).forEach((t) => t.dispose());
      Object.values(swatchMaps).forEach((t) => t.dispose());
    },
  };
}

export async function checkPublicM4FbxExists(): Promise<boolean> {
  try {
    const statusRes = await fetch('/api/m4-fbx/status');
    if (statusRes.ok) {
      const json = (await statusRes.json()) as { exists?: boolean };
      if (typeof json.exists === 'boolean') return json.exists;
    }
  } catch {
    // Fallback to static HEAD check
  }
  try {
    const res = await fetch('/models/m4/M4.fbx', { method: 'HEAD' });
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    return !contentType.includes('text/html');
  } catch {
    return false;
  }
}

export async function uploadM4FbxToServer(buffer: ArrayBuffer): Promise<boolean> {
  try {
    const res = await fetch('/api/m4-fbx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buffer,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export function buildFbxAssemblyFromObject(
  object: THREE.Group,
  bundle: M4TextureBundle,
  isSoftwareGl: boolean,
): LoadedM4FbxResult {
  const report: FbxMeshReportItem[] = [];
  const unknownMeshes: string[] = [];
  const createdMaterials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    if (mesh.geometry) {
      geometries.push(mesh.geometry);
    }

    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = origMats.map((mat) => {
      if (!mat) return mat;
      const category = classifyM4FbxMeshName(mesh.name, mat.name);
      report.push({
        meshName: mesh.name || '(unnamed)',
        materialName: mat.name || '(unnamed)',
        category,
      });

      if (category === 'unknown') {
        unknownMeshes.push(`${mesh.name || 'mesh'} (${mat.name || 'mat'})`);
        return mat;
      }

      const std = new THREE.MeshStandardMaterial({
        name: mat.name || '',
        color: 0xffffff,
        roughness: category === 'glove' ? 0.72 : category === 'hand' ? 0.62 : category === 'bullet' ? 0.28 : 0.48,
        metalness: category === 'bullet' ? 0.85 : category === 'm4' ? 0.68 : 0.08,
      });

      if (category === 'glove') {
        std.map = bundle.fbxMaps.gloveColor;
        std.normalMap = bundle.fbxMaps.gloveNormal;
      } else if (category === 'hand') {
        std.map = bundle.fbxMaps.handColor;
        std.normalMap = bundle.fbxMaps.handNormal;
      } else if (category === 'bullet') {
        std.map = bundle.fbxMaps.bulletColor;
        std.normalMap = bundle.fbxMaps.bulletNormal;
      } else {
        std.map = bundle.fbxMaps.m4Color;
        std.normalMap = bundle.fbxMaps.m4Normal;
      }

      std.needsUpdate = true;
      createdMaterials.push(std);
      return std;
    });

    const firstOrigMat = origMats[0];
    mesh.userData.origMatName = firstOrigMat?.name || '';
    mesh.userData.noorCategory = classifyM4FbxMeshName(mesh.name, firstOrigMat?.name || '');
    mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
  });

  if (unknownMeshes.length > 0) {
    console.info('[NOOR WAR M4 FBX] Unknown mesh/material names (left unmapped):', unknownMeshes);
  }
  console.info('[NOOR WAR M4 FBX] Traversed meshes:', report);

  // Normalize FBX scale/pivot into an inner alignment group so wrapper stays unrotated along +X
  const wrapper = new THREE.Group();
  wrapper.name = 'NOOR_WAR_M4_FBX';

  const alignGroup = new THREE.Group();
  const magMeshes: { obj: THREE.Object3D; restPos: THREE.Vector3 }[] = [];

  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const targetLen = 0.96;
  const scale = targetLen / maxDim;

  object.scale.setScalar(scale);
  object.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

  object.traverse((child) => {
    const n = (child.name || '').toLowerCase();
    if (n.includes('mag') || n.includes('clip')) {
      magMeshes.push({ obj: child, restPos: child.position.clone() });
    }
  });

  // Align longest horizontal dimension to +X axis if FBX is exported along Z
  if (size.z > size.x * 1.15) {
    alignGroup.rotation.y = Math.PI / 2;
  }
  alignGroup.add(object);
  wrapper.add(alignGroup);

  const alignedBox = new THREE.Box3().setFromObject(wrapper);
  const alignedSize = alignedBox.getSize(new THREE.Vector3());
  const rifleLength = Math.max(0.2, alignedSize.x);
  wrapper.updateMatrixWorld(true);

  // Detect and hide any duplicate/rear magazine (and adjacent orphaned bullets) inside M4.FBX
  const meshCandidates: Array<{
    index: number;
    mesh: THREE.Mesh;
    name: string;
    materialName: string;
    category: M4MeshCategory;
    centerX: number;
    isBullet: boolean;
  }> = [];
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();

  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const firstMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = String(mesh.userData.origMatName || firstMat?.name || '');
    const category =
      (mesh.userData.noorCategory as M4MeshCategory | undefined) ??
      classifyM4FbxMeshName(mesh.name, matName);
    tmpBox.setFromObject(mesh);
    tmpBox.getCenter(tmpCenter);
    meshCandidates.push({
      index: meshCandidates.length,
      mesh,
      name: mesh.name || '',
      materialName: matName,
      category,
      centerX: tmpCenter.x,
      isBullet: category === 'bullet',
    });
  });

  const hiddenIndices = new Set(selectHiddenRearMagIndices(meshCandidates, rifleLength));
  if (hiddenIndices.size > 0) {
    const hiddenNames: string[] = [];
    meshCandidates.forEach((cand) => {
      if (hiddenIndices.has(cand.index)) {
        cand.mesh.visible = false;
        hiddenNames.push(cand.name || '(unnamed)');
      }
    });
    // Exclude hidden rear mags from reload animation list
    for (let i = magMeshes.length - 1; i >= 0; i--) {
      if (!magMeshes[i].obj.visible) {
        magMeshes.splice(i, 1);
      }
    }
    console.info('[NOOR WAR M4 FBX] Hidden rear/duplicate magazine meshes:', hiddenNames);
  }

  // Compute exact barrel tip strictly from visible non-mag 'm4' weapon mesh vertices (bone-skinned safe!)
  const weaponTipPoints: Array<{ x: number; y: number; z: number }> = [];
  const vTmp = new THREE.Vector3();
  const invWrapper = new THREE.Matrix4().copy(wrapper.matrixWorld).invert();
  const meshToWrapper = new THREE.Matrix4();
  const candWorldBox = new THREE.Box3();
  const candWrapperBox = new THREE.Box3();
  let maxM4BoxX = -Infinity;

  meshCandidates.forEach((cand) => {
    if (hiddenIndices.has(cand.index) || cand.category !== 'm4') return;
    if (isMagMeshName(cand.name, cand.materialName)) return;

    candWorldBox.setFromObject(cand.mesh);
    if (!candWorldBox.isEmpty()) {
      candWrapperBox.copy(candWorldBox).applyMatrix4(invWrapper);
      if (candWrapperBox.max.x > maxM4BoxX) maxM4BoxX = candWrapperBox.max.x;
    }

    const posAttr = cand.mesh.geometry?.attributes?.position;
    if (!posAttr) return;
    meshToWrapper.multiplyMatrices(invWrapper, cand.mesh.matrixWorld);
    const skinned = cand.mesh as THREE.SkinnedMesh;
    const isSkinned = Boolean(skinned.isSkinnedMesh && typeof skinned.applyBoneTransform === 'function');
    if (isSkinned && skinned.skeleton) {
      skinned.skeleton.update();
    }
    const step = Math.max(1, Math.floor(posAttr.count / 4000));
    for (let i = 0; i < posAttr.count; i += step) {
      vTmp.fromBufferAttribute(posAttr, i);
      if (isSkinned) {
        try {
          skinned.applyBoneTransform(i, vTmp);
        } catch {
          // keep local vertex
        }
      }
      vTmp.applyMatrix4(meshToWrapper);
      weaponTipPoints.push({ x: vTmp.x, y: vTmp.y, z: vTmp.z });
    }
  });

  const [rawTipX, tipY, tipZ] = computeBarrelTipFromPoints(weaponTipPoints, [
    Math.max(0.35, Number.isFinite(maxM4BoxX) ? maxM4BoxX : alignedBox.max.x),
    0.095,
    0,
  ]);
  const tipX = Number.isFinite(maxM4BoxX) && rawTipX < maxM4BoxX - 0.04 ? maxM4BoxX + 0.008 : rawTipX;
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'FBX_MuzzlePoint';
  muzzlePoint.position.set(tipX, tipY, tipZ);
  wrapper.add(muzzlePoint);
  console.info('[NOOR WAR M4 FBX] MuzzleTip:', {
    tipX: Number(tipX.toFixed(3)),
    tipY: Number(tipY.toFixed(3)),
    tipZ: Number(tipZ.toFixed(3)),
    rawTipX: Number(rawTipX.toFixed(3)),
    maxM4BoxX: Number(maxM4BoxX.toFixed(3)),
    boxMaxX: Number(alignedBox.max.x.toFixed(3)),
  });

  const setReloadProgress = (progress: number) => {
    if (progress <= 0 || progress >= 1) {
      wrapper.rotation.set(wrapper.rotation.x, wrapper.rotation.y, 0);
      magMeshes.forEach((m) => m.obj.position.copy(m.restPos));
      return;
    }
    const tilt = Math.sin(progress * Math.PI) * 0.24;
    wrapper.rotation.z = tilt;
    const dropFrac = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
    magMeshes.forEach((m) => {
      m.obj.position.set(m.restPos.x, m.restPos.y - dropFrac * (0.28 / scale), m.restPos.z);
    });
  };

  return {
    group: wrapper,
    muzzlePoint,
    report,
    unknownMeshes,
    setReloadProgress,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      createdMaterials.forEach((m) => m.dispose());
    },
  };
}

export function parseM4FbxArrayBuffer(
  buffer: ArrayBuffer,
  bundle: M4TextureBundle,
  isSoftwareGl: boolean,
): LoadedM4FbxResult {
  const loader = new FBXLoader();
  const object = loader.parse(buffer, '/models/m4/');
  return buildFbxAssemblyFromObject(object, bundle, isSoftwareGl);
}

export function loadPublicM4Fbx(
  bundle: M4TextureBundle,
  isSoftwareGl: boolean,
): Promise<LoadedM4FbxResult | null> {
  return checkPublicM4FbxExists().then((exists) => {
    if (!exists) return null;
    return new Promise<LoadedM4FbxResult | null>((resolve) => {
      const loader = new FBXLoader();
      loader.setResourcePath('/models/m4/textures/');
      loader.load(
        '/models/m4/M4.fbx',
        (obj) => resolve(buildFbxAssemblyFromObject(obj, bundle, isSoftwareGl)),
        undefined,
        () => resolve(null),
      );
    });
  });
}

const DB_NAME = 'noor_war_assets_db';
const STORE_NAME = 'models';

function openAssetsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePersistedM4Fbx(buffer: ArrayBuffer, name: string): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ buffer, name }, 'M4_FBX');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage unavailability
  }
}

export async function loadPersistedM4Fbx(): Promise<{ buffer: ArrayBuffer; name: string } | null> {
  try {
    const db = await openAssetsDb();
    const record = await new Promise<{ buffer: ArrayBuffer; name: string } | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('M4_FBX');
      req.onsuccess = () => resolve((req.result as { buffer: ArrayBuffer; name: string }) ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

