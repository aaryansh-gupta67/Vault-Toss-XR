import * as THREE from 'three';

export interface ProceduralTextureSet {
  feltMap: THREE.CanvasTexture;
  feltBump: THREE.CanvasTexture;
  walnutMap: THREE.CanvasTexture;
  walnutBump: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  coinFaceMap: THREE.CanvasTexture;
  floorTileMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Generates all procedural PBR textures in code so the scene has zero external
 * 404 asset dependencies and razor-sharp micro-relief on felt, wood, and brass.
 */
export function createProceduralTextures(maxAnisotropy = 4): ProceduralTextureSet {
  // 1. Emerald casino-vault felt with subtle radial inlay & woven grain
  const feltCanvas = makeCanvas(512, 512);
  const fCtx = feltCanvas.getContext('2d')!;
  const feltGrad = fCtx.createRadialGradient(256, 230, 30, 256, 256, 360);
  feltGrad.addColorStop(0, '#175442');
  feltGrad.addColorStop(0.6, '#103c30');
  feltGrad.addColorStop(1, '#0a261f');
  fCtx.fillStyle = feltGrad;
  fCtx.fillRect(0, 0, 512, 512);

  // Subtle woven fiber speckles
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const bright = Math.random() > 0.5;
    fCtx.fillStyle = bright ? 'rgba(95, 190, 150, 0.055)' : 'rgba(4, 18, 13, 0.09)';
    fCtx.fillRect(x, y, 2, 1);
  }

  // Fine gold art-deco guide arcs on table felt
  fCtx.strokeStyle = 'rgba(232, 188, 92, 0.34)';
  fCtx.lineWidth = 3;
  fCtx.strokeRect(26, 26, 460, 460);
  fCtx.strokeStyle = 'rgba(232, 188, 92, 0.2)';
  fCtx.lineWidth = 1.5;
  fCtx.strokeRect(38, 38, 436, 436);
  fCtx.beginPath();
  fCtx.arc(256, 170, 96, 0, Math.PI * 2);
  fCtx.strokeStyle = 'rgba(240, 196, 98, 0.28)';
  fCtx.lineWidth = 2;
  fCtx.stroke();

  const feltMap = new THREE.CanvasTexture(feltCanvas);
  feltMap.colorSpace = THREE.SRGBColorSpace;
  feltMap.anisotropy = maxAnisotropy;

  // Felt bump (linear)
  const feltBumpCanvas = makeCanvas(256, 256);
  const fbCtx = feltBumpCanvas.getContext('2d')!;
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const v = 100 + Math.floor(Math.random() * 60);
    fbCtx.fillStyle = `rgb(${v},${v},${v})`;
    fbCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const feltBump = new THREE.CanvasTexture(feltBumpCanvas);
  feltBump.wrapS = THREE.RepeatWrapping;
  feltBump.wrapT = THREE.RepeatWrapping;
  feltBump.repeat.set(3, 2);

  // 2. Dark walnut wood grain albedo & bump
  const woodCanvas = makeCanvas(512, 256);
  const wCtx = woodCanvas.getContext('2d')!;
  const wbCanvas = makeCanvas(512, 256);
  const wbCtx = wbCanvas.getContext('2d')!;

  wCtx.fillStyle = '#3b2416';
  wCtx.fillRect(0, 0, 512, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 256);

  for (let y = 0; y < 256; y++) {
    const wave =
      Math.sin(y * 0.14) * 0.5 +
      Math.sin(y * 0.055 + 1.3) * 0.35 +
      Math.sin(y * 0.37) * 0.15;
    const shade = 0.5 + 0.5 * wave;
    const r = Math.floor(48 + shade * 38);
    const g = Math.floor(28 + shade * 24);
    const b = Math.floor(15 + shade * 14);
    wCtx.fillStyle = `rgb(${r},${g},${b})`;
    wCtx.fillRect(0, y, 512, 1);

    const bv = Math.floor(96 + shade * 64);
    wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    wbCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 120; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 512;
    const len = 40 + Math.random() * 140;
    wCtx.fillStyle = 'rgba(20, 10, 4, 0.25)';
    wCtx.fillRect(x, y, len, 1.5);
  }

  const walnutMap = new THREE.CanvasTexture(woodCanvas);
  walnutMap.colorSpace = THREE.SRGBColorSpace;
  walnutMap.wrapS = THREE.RepeatWrapping;
  walnutMap.wrapT = THREE.RepeatWrapping;
  walnutMap.anisotropy = maxAnisotropy;

  const walnutBump = new THREE.CanvasTexture(wbCanvas);
  walnutBump.wrapS = THREE.RepeatWrapping;
  walnutBump.wrapT = THREE.RepeatWrapping;

  // 3. Brushed brass roughness map (linear)
  const brassCanvas = makeCanvas(256, 256);
  const brCtx = brassCanvas.getContext('2d')!;
  brCtx.fillStyle = '#484848';
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 42 + Math.floor(Math.random() * 56);
    brCtx.fillStyle = `rgb(${v},${v},${v})`;
    brCtx.fillRect(0, y, 256, 1);
  }
  const brassRoughness = new THREE.CanvasTexture(brassCanvas);
  brassRoughness.wrapS = THREE.RepeatWrapping;
  brassRoughness.wrapT = THREE.RepeatWrapping;

  // 4. Soft radial contact shadow
  const shCanvas = makeCanvas(128, 128);
  const sCtx = shCanvas.getContext('2d')!;
  const shGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = shGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 5. Embossed gold coin face emblem
  const coinCanvas = makeCanvas(256, 256);
  const cCtx = coinCanvas.getContext('2d')!;
  const cGrad = cCtx.createRadialGradient(108, 98, 16, 128, 128, 128);
  cGrad.addColorStop(0, '#ffe28a');
  cGrad.addColorStop(0.65, '#d9a134');
  cGrad.addColorStop(1, '#9c6c18');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = '#6f480a';
  cCtx.lineWidth = 10;
  cCtx.beginPath();
  cCtx.arc(128, 128, 108, 0, Math.PI * 2);
  cCtx.stroke();
  cCtx.strokeStyle = '#fff0b3';
  cCtx.lineWidth = 4;
  cCtx.beginPath();
  cCtx.arc(128, 128, 94, 0, Math.PI * 2);
  cCtx.stroke();
  // Star / vault crest in center
  cCtx.fillStyle = '#fff3c4';
  cCtx.strokeStyle = '#8b5d0f';
  cCtx.lineWidth = 4;
  cCtx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 58 : 26;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const px = 128 + Math.cos(a) * r;
    const py = 128 + Math.sin(a) * r;
    if (i === 0) cCtx.moveTo(px, py);
    else cCtx.lineTo(px, py);
  }
  cCtx.closePath();
  cCtx.fill();
  cCtx.stroke();
  const coinFaceMap = new THREE.CanvasTexture(coinCanvas);
  coinFaceMap.colorSpace = THREE.SRGBColorSpace;
  coinFaceMap.anisotropy = maxAnisotropy;

  // 6. Architectural smoked-marble gallery floor tiles
  const floorCanvas = makeCanvas(512, 512);
  const flCtx = floorCanvas.getContext('2d')!;
  flCtx.fillStyle = '#141a22';
  flCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const alt = (row + col) % 2 === 0;
      flCtx.fillStyle = alt ? '#1a222c' : '#151c24';
      flCtx.fillRect(col * 256 + 4, row * 256 + 4, 248, 248);
      flCtx.strokeStyle = 'rgba(218, 179, 98, 0.14)';
      flCtx.lineWidth = 2;
      flCtx.strokeRect(col * 256 + 10, row * 256 + 10, 236, 236);
    }
  }
  const floorTileMap = new THREE.CanvasTexture(floorCanvas);
  floorTileMap.colorSpace = THREE.SRGBColorSpace;
  floorTileMap.wrapS = THREE.RepeatWrapping;
  floorTileMap.wrapT = THREE.RepeatWrapping;
  floorTileMap.repeat.set(6, 6);
  floorTileMap.anisotropy = maxAnisotropy;

  return {
    feltMap,
    feltBump,
    walnutMap,
    walnutBump,
    brassRoughness,
    contactShadow,
    coinFaceMap,
    floorTileMap,
    dispose: () => {
      feltMap.dispose();
      feltBump.dispose();
      walnutMap.dispose();
      walnutBump.dispose();
      brassRoughness.dispose();
      contactShadow.dispose();
      coinFaceMap.dispose();
      floorTileMap.dispose();
    },
  };
}
