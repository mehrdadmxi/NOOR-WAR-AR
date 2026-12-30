import * as THREE from 'three';

export interface ProceduralTextureSet {
  metalRoughness: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  polymerBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  arenaGrid: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextureSet(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Bead-blasted Matte Anodized Metal Roughness & Subtle Micro-Bump (zero directional barcode striping)
  const [mCanvas, mCtx] = makeCanvas(256);
  mCtx.fillStyle = '#c8c8c8';
  mCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 186 + Math.floor((Math.random() - 0.5) * 26);
    mCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    mCtx.fillRect(x, y, 2, 2);
  }
  const metalRoughness = new THREE.CanvasTexture(mCanvas);
  metalRoughness.wrapS = THREE.RepeatWrapping;
  metalRoughness.wrapT = THREE.RepeatWrapping;
  metalRoughness.repeat.set(2, 2);
  metalRoughness.anisotropy = maxAnisotropy;

  const [mbCanvas, mbCtx] = makeCanvas(256);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 128 + Math.floor((Math.random() - 0.5) * 18);
    mbCtx.fillStyle = `rgb(${v},${v},${v})`;
    mbCtx.fillRect(x, y, 2, 2);
  }
  const metalBump = new THREE.CanvasTexture(mbCanvas);
  metalBump.wrapS = THREE.RepeatWrapping;
  metalBump.wrapT = THREE.RepeatWrapping;
  metalBump.repeat.set(2, 2);

  // 2. Persian Walnut Wood Grain (Color + Bump)
  const [wCanvas, wCtx] = makeCanvas(256);
  wCtx.fillStyle = '#6f3e22';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 16;
    const dark = (y % 14 < 4) ? -18 : 8;
    const r = Math.max(40, Math.min(165, 112 + dark + wave * 0.5));
    const g = Math.max(20, Math.min(100, 62 + dark * 0.6 + wave * 0.25));
    const b = Math.max(10, Math.min(60, 34 + dark * 0.4));
    wCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    wCtx.fillRect(0, y, 256, 2);
  }
  const woodColor = new THREE.CanvasTexture(wCanvas);
  woodColor.colorSpace = THREE.SRGBColorSpace;
  woodColor.wrapS = THREE.RepeatWrapping;
  woodColor.wrapT = THREE.RepeatWrapping;
  woodColor.anisotropy = maxAnisotropy;

  const [wbCanvas, wbCtx] = makeCanvas(256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 128 + ((y % 12 < 4) ? -28 : 16);
    wbCtx.fillStyle = `rgb(${v},${v},${v})`;
    wbCtx.fillRect(0, y, 256, 2);
  }
  const woodBump = new THREE.CanvasTexture(wbCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;

  // 3. Stippled Tactical Polymer Bump
  const [pCanvas, pCtx] = makeCanvas(128);
  pCtx.fillStyle = '#7a7a7a';
  pCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const v = Math.random() > 0.5 ? 165 : 90;
    pCtx.fillStyle = `rgb(${v},${v},${v})`;
    pCtx.fillRect(x, y, 2, 2);
  }
  const polymerBump = new THREE.CanvasTexture(pCanvas);
  polymerBump.wrapS = THREE.RepeatWrapping;
  polymerBump.wrapT = THREE.RepeatWrapping;
  polymerBump.repeat.set(4, 4);

  // 4. Radial Contact Shadow
  const [sCanvas, sCtx] = makeCanvas(256);
  const grad = sCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.32)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(sCanvas);

  // 5. Tactical AR Grid Floor
  const [gCanvas, gCtx] = makeCanvas(512);
  gCtx.fillStyle = '#070D1B';
  gCtx.fillRect(0, 0, 512, 512);
  gCtx.strokeStyle = 'rgba(6, 182, 212, 0.14)';
  gCtx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }
  gCtx.strokeStyle = 'rgba(59, 130, 246, 0.32)';
  gCtx.lineWidth = 2;
  gCtx.strokeRect(1, 1, 510, 510);
  const arenaGrid = new THREE.CanvasTexture(gCanvas);
  arenaGrid.colorSpace = THREE.SRGBColorSpace;
  arenaGrid.wrapS = THREE.RepeatWrapping;
  arenaGrid.wrapT = THREE.RepeatWrapping;
  arenaGrid.repeat.set(24, 24);
  arenaGrid.anisotropy = maxAnisotropy;

  return {
    metalRoughness,
    metalBump,
    woodColor,
    woodBump,
    polymerBump,
    contactShadow,
    arenaGrid,
    dispose: () => {
      metalRoughness.dispose();
      metalBump.dispose();
      woodColor.dispose();
      woodBump.dispose();
      polymerBump.dispose();
      contactShadow.dispose();
      arenaGrid.dispose();
    },
  };
}
