import * as THREE from 'three';
import type {CollectibleKind, ProjectileKind, VaultId} from '../types';
import {COLLECTIBLE_SPECS, VAULT_SPECS} from './rules';
import type {ProceduralTextureSet} from './textures';

export interface VaultVisualMaterials {
  walnut: THREE.MeshStandardMaterial;
  felt: THREE.MeshStandardMaterial;
  brass: THREE.MeshPhysicalMaterial;
  brassDark: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  coinFace: THREE.MeshPhysicalMaterial;
  goldIngot: THREE.MeshPhysicalMaterial;
  emeraldGem: THREE.MeshPhysicalMaterial;
  jackpotStar: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

export function createVaultMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): VaultVisualMaterials {
  const walnut = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.walnutMap,
    bumpMap: textures.walnutBump,
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.05,
  });

  const felt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.feltMap,
    bumpMap: textures.feltBump,
    bumpScale: 0.004,
    roughness: 0.92,
    metalness: 0.0,
  });

  const brass = new THREE.MeshPhysicalMaterial({
    color: 0xe2b755,
    metalness: 0.92,
    roughness: 0.24,
    roughnessMap: textures.brassRoughness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
    anisotropy: isSoftwareGl ? 0 : 0.6,
  });

  const brassDark = new THREE.MeshStandardMaterial({
    color: 0x6b5020,
    metalness: 0.78,
    roughness: 0.42,
  });

  const slate = new THREE.MeshStandardMaterial({
    color: 0x1c2430,
    roughness: 0.74,
    metalness: 0.16,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.88,
    metalness: 0.04,
  });

  const coinFace = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.coinFaceMap,
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
  });

  const goldIngot = new THREE.MeshPhysicalMaterial({
    color: 0xffd058,
    metalness: 0.96,
    roughness: 0.16,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
  });

  const emeraldGem = new THREE.MeshPhysicalMaterial({
    color: 0x26d08b,
    metalness: 0.18,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x0b5235,
    emissiveIntensity: 0.55,
  });

  const jackpotStar = new THREE.MeshPhysicalMaterial({
    color: 0xffe478,
    metalness: 0.92,
    roughness: 0.12,
    clearcoat: 1.0,
    emissive: 0xf09f1f,
    emissiveIntensity: 0.65,
  });

  return {
    walnut,
    felt,
    brass,
    brassDark,
    slate,
    rubber,
    coinFace,
    goldIngot,
    emeraldGem,
    jackpotStar,
    dispose: () => {
      walnut.dispose();
      felt.dispose();
      brass.dispose();
      brassDark.dispose();
      slate.dispose();
      rubber.dispose();
      coinFace.dispose();
      goldIngot.dispose();
      emeraldGem.dispose();
      jackpotStar.dispose();
    },
  };
}

/**
 * Helper to create a crisp canvas plaque label for 3D multiplier rings (e.g. "×5").
 */
export function createMultiplierBadge(
  text: string,
  colorHex: number,
): {mesh: THREE.Mesh; texture: THREE.CanvasTexture; material: THREE.MeshBasicMaterial} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const color = `#${colorHex.toString(16).padStart(6, '0')}`;

  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = 'rgba(14, 19, 26, 0.9)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 100, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = '800 68px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.09), material);
  return {mesh, texture, material};
}

/**
 * Composite 10-part luxury walnut, brass & emerald-felt Arcade Vault Table.
 * Table top surface sits at local y = 0 for clean physics alignment.
 */
export function buildVaultTable(
  materials: VaultVisualMaterials,
  textures: ProceduralTextureSet,
): {group: THREE.Group; disposables: Array<{dispose: () => void}>} {
  const group = new THREE.Group();
  group.name = 'VaultArcadeTable';
  const disposables: Array<{dispose: () => void}> = [];

  // 1. Primary emerald felt bed
  const bedGeo = new THREE.BoxGeometry(1.38, 0.04, 1.12);
  const bed = new THREE.Mesh(bedGeo, materials.felt);
  bed.position.set(0, -0.02, -0.04);
  bed.receiveShadow = true;
  group.add(bed);
  disposables.push(bedGeo);

  // 2. Dark walnut outer apron chassis
  const chassisGeo = new THREE.BoxGeometry(1.52, 0.14, 1.26);
  const chassis = new THREE.Mesh(chassisGeo, materials.walnut);
  chassis.position.set(0, -0.085, -0.04);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);
  disposables.push(chassisGeo);

  // 3. Raised walnut rails (left, right, back, front low lip)
  const sideRailGeo = new THREE.BoxGeometry(0.08, 0.12, 1.26);
  const leftRail = new THREE.Mesh(sideRailGeo, materials.walnut);
  leftRail.position.set(-0.72, 0.025, -0.04);
  leftRail.castShadow = true;
  leftRail.receiveShadow = true;
  const rightRail = new THREE.Mesh(sideRailGeo, materials.walnut);
  rightRail.position.set(0.72, 0.025, -0.04);
  rightRail.castShadow = true;
  rightRail.receiveShadow = true;

  const backRailGeo = new THREE.BoxGeometry(1.52, 0.22, 0.09);
  const backRail = new THREE.Mesh(backRailGeo, materials.walnut);
  backRail.position.set(0, 0.075, -0.625);
  backRail.castShadow = true;
  backRail.receiveShadow = true;

  const frontLipGeo = new THREE.BoxGeometry(1.38, 0.045, 0.05);
  const frontLip = new THREE.Mesh(frontLipGeo, materials.brassDark);
  frontLip.position.set(0, 0.015, 0.54);
  group.add(leftRail, rightRail, backRail, frontLip);
  disposables.push(sideRailGeo, backRailGeo, frontLipGeo);

  // 4. Brushed brass rail top trim bars
  const sideTrimGeo = new THREE.BoxGeometry(0.086, 0.018, 1.268);
  const leftTrim = new THREE.Mesh(sideTrimGeo, materials.brass);
  leftTrim.position.set(-0.72, 0.09, -0.04);
  const rightTrim = new THREE.Mesh(sideTrimGeo, materials.brass);
  rightTrim.position.set(0.72, 0.09, -0.04);
  const backTrimGeo = new THREE.BoxGeometry(1.53, 0.02, 0.096);
  const backTrim = new THREE.Mesh(backTrimGeo, materials.brass);
  backTrim.position.set(0, 0.19, -0.625);
  group.add(leftTrim, rightTrim, backTrim);
  disposables.push(sideTrimGeo, backTrimGeo);

  // 5. Four brass corner brackets
  const cornerGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.15, 16);
  const corners = [
    [-0.72, -0.625],
    [0.72, -0.625],
    [-0.72, 0.545],
    [0.72, 0.545],
  ];
  for (const [cx, cz] of corners) {
    const bracket = new THREE.Mesh(cornerGeo, materials.brass);
    bracket.position.set(cx, 0.02, cz);
    bracket.castShadow = true;
    group.add(bracket);
  }
  disposables.push(cornerGeo);

  // 6. Sculpted pedestal base & twin tapered legs grounded cleanly to floor
  const pedColumnGeo = new THREE.CylinderGeometry(0.18, 0.25, 0.72, 24);
  const pedColumn = new THREE.Mesh(pedColumnGeo, materials.slate);
  pedColumn.position.set(0, -0.5, -0.04);
  pedColumn.castShadow = true;
  pedColumn.receiveShadow = true;

  const pedCollarGeo = new THREE.CylinderGeometry(0.28, 0.24, 0.06, 24);
  const pedCollar = new THREE.Mesh(pedCollarGeo, materials.brass);
  pedCollar.position.set(0, -0.17, -0.04);

  const pedFootGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.05, 32);
  const pedFoot = new THREE.Mesh(pedFootGeo, materials.slate);
  pedFoot.position.set(0, -0.84, -0.04);
  pedFoot.receiveShadow = true;

  const footRingGeo = new THREE.TorusGeometry(0.48, 0.015, 10, 40);
  const footRing = new THREE.Mesh(footRingGeo, materials.brass);
  footRing.rotation.x = Math.PI / 2;
  footRing.position.set(0, -0.815, -0.04);
  group.add(pedColumn, pedCollar, pedFoot, footRing);
  disposables.push(pedColumnGeo, pedCollarGeo, pedFootGeo, footRingGeo);

  // 7. Front treasure launch tray cradle (brass rails + velvet strip)
  const trayBaseGeo = new THREE.BoxGeometry(0.56, 0.022, 0.14);
  const trayBase = new THREE.Mesh(trayBaseGeo, materials.slate);
  trayBase.position.set(0, 0.011, 0.39);
  trayBase.receiveShadow = true;
  const trayRimGeo = new THREE.BoxGeometry(0.58, 0.018, 0.018);
  const trayFrontRim = new THREE.Mesh(trayRimGeo, materials.brass);
  trayFrontRim.position.set(0, 0.024, 0.458);
  const trayBackRim = new THREE.Mesh(trayRimGeo, materials.brass);
  trayBackRim.position.set(0, 0.024, 0.322);
  group.add(trayBase, trayFrontRim, trayBackRim);
  disposables.push(trayBaseGeo, trayRimGeo);

  // 8. Soft contact shadow under pedestal on floor
  const shadowGeo = new THREE.CircleGeometry(0.95, 32);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, -0.86, -0.04);
  group.add(shadowDisc);
  disposables.push(shadowGeo, shadowMat);

  return {group, disposables};
}

export interface VaultTargetAssembly {
  id: VaultId;
  group: THREE.Group;
  ringMesh: THREE.Object3D;
  glowMat: THREE.MeshStandardMaterial;
  badgeMesh: THREE.Mesh;
  flash: number;
  basePos: THREE.Vector3;
  disposables: Array<{dispose: () => void}>;
}

/**
 * Composite Vault Target assemblies:
 * - Left & Right: Flared brass funnel hoppers with glowing multiplier collars
 * - Center: Elevated spinning Crown Jackpot Gyroscope Ring!
 */
export function buildVaultTarget(
  id: VaultId,
  materials: VaultVisualMaterials,
): VaultTargetAssembly {
  const spec = VAULT_SPECS[id];
  const group = new THREE.Group();
  group.name = `VaultTarget_${id}`;
  const basePos = new THREE.Vector3(spec.position.x, spec.position.y, spec.position.z);
  group.position.copy(basePos);
  const disposables: Array<{dispose: () => void}> = [];

  const glowMat = new THREE.MeshStandardMaterial({
    color: spec.colorHex,
    emissive: spec.colorHex,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.35,
  });
  disposables.push(glowMat);

  let ringMesh: THREE.Object3D;

  if (id === 'center') {
    // Crown Jackpot Ring: sculpted double-ring gyroscope on brass support arch
    const gyro = new THREE.Group();
    const outerRingGeo = new THREE.TorusGeometry(0.145, 0.017, 16, 40);
    const outerRing = new THREE.Mesh(outerRingGeo, materials.brass);
    outerRing.castShadow = true;

    const innerGlowGeo = new THREE.TorusGeometry(0.122, 0.009, 12, 36);
    const innerGlow = new THREE.Mesh(innerGlowGeo, glowMat);

    // 4 decorative crown prongs around the ring
    const prongGeo = new THREE.OctahedronGeometry(0.022, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const prong = new THREE.Mesh(prongGeo, materials.brass);
      prong.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0);
      prong.rotation.z = a;
      gyro.add(prong);
    }

    // Well catch basin glow disc below the ring
    const catchDiscGeo = new THREE.CircleGeometry(0.118, 32);
    const catchDiscMat = new THREE.MeshBasicMaterial({
      color: spec.colorHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const catchDisc = new THREE.Mesh(catchDiscGeo, catchDiscMat);

    gyro.add(outerRing, innerGlow, catchDisc);
    gyro.rotation.x = Math.PI * 0.14;
    group.add(gyro);
    ringMesh = gyro;

    // Support pedestal behind center ring down to table bed
    const standGeo = new THREE.CylinderGeometry(0.016, 0.028, 0.28, 12);
    const stand = new THREE.Mesh(standGeo, materials.brassDark);
    stand.position.set(0, -0.14, -0.12);
    const standBaseGeo = new THREE.CylinderGeometry(0.075, 0.088, 0.024, 20);
    const standBase = new THREE.Mesh(standBaseGeo, materials.brass);
    standBase.position.set(0, -0.23, -0.12);
    group.add(stand, standBase);

    // Floating lower funnel ring on table directly beneath Crown Ring
    const floorRingGeo = new THREE.TorusGeometry(0.13, 0.012, 12, 32);
    const floorRing = new THREE.Mesh(floorRingGeo, glowMat);
    floorRing.rotation.x = Math.PI / 2;
    floorRing.position.set(0, -0.232, 0.02);
    group.add(floorRing);

    disposables.push(
      outerRingGeo,
      innerGlowGeo,
      prongGeo,
      catchDiscGeo,
      catchDiscMat,
      standGeo,
      standBaseGeo,
      floorRingGeo,
    );
  } else {
    // Side Vault Chutes: flared lathe brass bowl + dark collector well + glowing rim
    const lathePts = [
      new THREE.Vector2(0.085, -0.07),
      new THREE.Vector2(0.115, -0.055),
      new THREE.Vector2(0.145, 0.0),
      new THREE.Vector2(0.165, 0.03),
      new THREE.Vector2(0.148, 0.035),
      new THREE.Vector2(0.125, 0.0),
      new THREE.Vector2(0.09, -0.052),
      new THREE.Vector2(0.0, -0.052),
    ];
    const funnelGeo = new THREE.LatheGeometry(lathePts, 28);
    const funnel = new THREE.Mesh(funnelGeo, materials.brass);
    funnel.position.y = -0.01;
    funnel.castShadow = true;
    funnel.receiveShadow = true;

    const wellGeo = new THREE.CylinderGeometry(0.095, 0.08, 0.02, 24);
    const well = new THREE.Mesh(wellGeo, materials.slate);
    well.position.y = -0.052;

    const rimGeo = new THREE.TorusGeometry(0.145, 0.012, 12, 32);
    const rim = new THREE.Mesh(rimGeo, glowMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.026;

    const holder = new THREE.Group();
    holder.add(funnel, well, rim);
    group.add(holder);
    ringMesh = rim;
    disposables.push(funnelGeo, wellGeo, rimGeo);
  }

  // Multiplier badge above each vault
  const badge = createMultiplierBadge(`×${spec.multiplier}`, spec.colorHex);
  badge.mesh.position.set(0, id === 'center' ? 0.23 : 0.145, -0.02);
  group.add(badge.mesh);
  disposables.push(badge.texture, badge.material, badge.mesh.geometry);

  return {
    id,
    group,
    ringMesh,
    glowMat,
    badgeMesh: badge.mesh,
    flash: 0,
    basePos,
    disposables,
  };
}

/**
 * Composite 4-part Brass & Glass Arcade Bumper Peg.
 */
export function buildBumperPeg(
  position: THREE.Vector3,
  materials: VaultVisualMaterials,
): {
  group: THREE.Group;
  capMat: THREE.MeshStandardMaterial;
  disposables: Array<{dispose: () => void}>;
} {
  const group = new THREE.Group();
  group.position.copy(position);
  const disposables: Array<{dispose: () => void}> = [];

  const baseGeo = new THREE.CylinderGeometry(0.044, 0.052, 0.028, 20);
  const base = new THREE.Mesh(baseGeo, materials.brass);
  base.position.y = 0.014;
  base.castShadow = true;

  const rubberGeo = new THREE.TorusGeometry(0.042, 0.014, 12, 24);
  const rubberRing = new THREE.Mesh(rubberGeo, materials.rubber);
  rubberRing.rotation.x = Math.PI / 2;
  rubberRing.position.y = 0.042;

  const capMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xd88718,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.25,
  });
  const capGeo = new THREE.CylinderGeometry(0.036, 0.04, 0.036, 20);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.072;
  cap.castShadow = true;

  const finialGeo = new THREE.SphereGeometry(0.016, 14, 12);
  const finial = new THREE.Mesh(finialGeo, materials.brass);
  finial.position.y = 0.095;

  group.add(base, rubberRing, cap, finial);
  disposables.push(baseGeo, rubberGeo, capGeo, finialGeo, capMat);
  return {group, capMat, disposables};
}

/**
 * Composite 3D Projectile Mesh builder for Coin, Gold Ingot, Emerald Gem, and Jackpot Star.
 */
export function buildProjectileMesh(
  kind: ProjectileKind,
  materials: VaultVisualMaterials,
): {group: THREE.Group; disposables: Array<{dispose: () => void}>} {
  const group = new THREE.Group();
  const disposables: Array<{dispose: () => void}> = [];

  if (kind === 'coin') {
    const discGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.014, 24);
    const rimGeo = new THREE.TorusGeometry(0.041, 0.0055, 10, 28);
    const disc = new THREE.Mesh(discGeo, [
      materials.brass,
      materials.coinFace,
      materials.coinFace,
    ]);
    disc.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, materials.goldIngot);
    rim.rotation.x = Math.PI / 2;
    group.add(disc, rim);
    disposables.push(discGeo, rimGeo);
  } else if (kind === 'ingot') {
    // Beveled trapezoidal gold bullion bar
    const shape = new THREE.Shape();
    shape.moveTo(-0.044, -0.02);
    shape.lineTo(0.044, -0.02);
    shape.lineTo(0.033, 0.02);
    shape.lineTo(-0.033, 0.02);
    shape.closePath();

    const barGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    barGeo.center();
    const bar = new THREE.Mesh(barGeo, materials.goldIngot);
    bar.rotation.x = Math.PI / 2;
    bar.castShadow = true;

    const inlayGeo = new THREE.BoxGeometry(0.048, 0.008, 0.022);
    const inlay = new THREE.Mesh(inlayGeo, materials.brassDark);
    inlay.position.y = 0.021;
    group.add(bar, inlay);
    disposables.push(barGeo, inlayGeo);
  } else if (kind === 'gem') {
    // Faceted emerald crystal with glowing brass girdle
    const gemGeo = new THREE.OctahedronGeometry(0.042, 0);
    const gem = new THREE.Mesh(gemGeo, materials.emeraldGem);
    gem.scale.set(1, 1.18, 1);
    gem.castShadow = true;

    const girdleGeo = new THREE.TorusGeometry(0.038, 0.0045, 8, 6);
    const girdle = new THREE.Mesh(girdleGeo, materials.brass);
    girdle.rotation.x = Math.PI / 2;
    group.add(gem, girdle);
    disposables.push(gemGeo, girdleGeo);
  } else {
    // 5-point extruded Jackpot Star medallion
    const star = new THREE.Shape();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 0.052 : 0.024;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) star.moveTo(x, y);
      else star.lineTo(x, y);
    }
    star.closePath();
    const starGeo = new THREE.ExtrudeGeometry(star, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    starGeo.center();
    const starMesh = new THREE.Mesh(starGeo, materials.jackpotStar);
    starMesh.castShadow = true;

    const coreGeo = new THREE.OctahedronGeometry(0.018, 0);
    const core = new THREE.Mesh(coreGeo, materials.emeraldGem);
    group.add(starMesh, core);
    disposables.push(starGeo, coreGeo);
  }

  return {group, disposables};
}

interface SparkParticle {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  color: THREE.Color;
}

const _dummyObj = new THREE.Object3D();

/**
 * Zero-GC pooled InstancedMesh particle ring buffer for coin sparks,
 * bumper flashes, and jackpot bursts.
 */
export class SparkParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly particles: SparkParticle[] = [];
  private readonly geo: THREE.OctahedronGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private cursor = 0;
  private readonly capacity: number;

  constructor(capacity = 140) {
    this.capacity = capacity;
    this.geo = new THREE.OctahedronGeometry(0.014, 0);
    this.mat = new THREE.MeshBasicMaterial({color: 0xffffff});
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 0.5,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
        color: new THREE.Color(0xffd25a),
      });
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, white);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  burst(origin: THREE.Vector3, count: number, colorHex: number, speed = 1.6) {
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      const p = this.particles[idx];
      this.cursor = (this.cursor + 1) % this.capacity;
      const theta = Math.random() * Math.PI * 2;
      const elev = 0.25 + Math.random() * 1.1;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.life = 0;
      p.maxLife = 0.38 + Math.random() * 0.34;
      p.pos.copy(origin);
      p.vel.set(
        Math.cos(theta) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 0.55,
        Math.sin(theta) * Math.cos(elev) * spd,
      );
      p.scale = 0.65 + Math.random() * 0.9;
      p.color.setHex(colorHex);
      if (Math.random() > 0.65) {
        p.color.offsetHSL(0.03, 0, 0.14);
      }
      this.mesh.setColorAt(idx, p.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummyObj.position.set(0, -99, 0);
        _dummyObj.scale.setScalar(0);
        _dummyObj.updateMatrix();
        this.mesh.setMatrixAt(i, _dummyObj.matrix);
        continue;
      }
      p.vel.y -= 4.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      _dummyObj.position.copy(p.pos);
      _dummyObj.rotation.set(p.life * 6, p.life * 9, 0);
      _dummyObj.scale.setScalar(p.scale * t);
      _dummyObj.updateMatrix();
      this.mesh.setMatrixAt(i, _dummyObj.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/**
 * Composite gleaming collectible coin floating in 3D space that players
 * can physically grab with tracked hands (or click/select on desktop).
 */
export function buildCollectibleCoinMesh(
  kind: CollectibleKind,
  materials: VaultVisualMaterials,
): {
  group: THREE.Group;
  coinBody: THREE.Group;
  haloMesh: THREE.Mesh;
  disposables: Array<{dispose: () => void}>;
} {
  const spec = COLLECTIBLE_SPECS[kind];
  const group = new THREE.Group();
  const coinBody = new THREE.Group();
  const disposables: Array<{dispose: () => void}> = [];

  const bodyMat =
    kind === 'emerald'
      ? materials.emeraldGem
      : kind === 'crown'
        ? materials.jackpotStar
        : materials.coinFace;

  // Standing embossed disc
  const discGeo = new THREE.CylinderGeometry(spec.radius * 0.86, spec.radius * 0.86, 0.014, 24);
  const disc = new THREE.Mesh(discGeo, [materials.brass, bodyMat, bodyMat]);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;

  const rimGeo = new THREE.TorusGeometry(spec.radius * 0.86, 0.0065, 10, 28);
  const rim = new THREE.Mesh(rimGeo, kind === 'crown' ? materials.jackpotStar : materials.goldIngot);

  coinBody.add(disc, rim);

  // Subtle center diamond emblem on crown/emerald coins
  if (kind !== 'gold') {
    const gemGeo = new THREE.OctahedronGeometry(spec.radius * 0.3, 0);
    const gem = new THREE.Mesh(
      gemGeo,
      kind === 'emerald' ? materials.brass : materials.emeraldGem,
    );
    gem.position.z = 0.009;
    const gemBack = gem.clone();
    gemBack.position.z = -0.009;
    coinBody.add(gem, gemBack);
    disposables.push(gemGeo);
  }

  // Outer rotating glowing aura ring signaling "Grab me in 3D space!"
  const haloGeo = new THREE.TorusGeometry(spec.radius * 1.18, 0.0042, 8, 32);
  const haloMat = new THREE.MeshBasicMaterial({
    color: spec.colorHex,
    transparent: true,
    opacity: 0.72,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);

  group.add(coinBody, haloMesh);
  disposables.push(discGeo, rimGeo, haloGeo, haloMat);
  return {group, coinBody, haloMesh, disposables};
}

/**
 * Immersive VR sanctuary rotunda for Android XR VR mode (and desktop VR toggle).
 * Surrounds the player with smoked-slate architecture, walnut columns, and golden brass rings.
 */
export function buildVRVaultRotunda(
  materials: VaultVisualMaterials,
  textures: ProceduralTextureSet,
): {group: THREE.Group; disposables: Array<{dispose: () => void}>} {
  const group = new THREE.Group();
  group.name = 'VRVaultRotunda';
  const disposables: Array<{dispose: () => void}> = [];

  // Smoked-marble circular gallery floor
  const floorGeo = new THREE.CircleGeometry(7.5, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorTileMap,
    roughness: 0.38,
    metalness: 0.28,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.004;
  floor.receiveShadow = true;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  // Curved obsidian-slate rotunda wall cylinder
  const wallGeo = new THREE.CylinderGeometry(5.6, 5.6, 4.4, 36, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x101822,
    roughness: 0.78,
    metalness: 0.14,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 2.2;
  group.add(wall);
  disposables.push(wallGeo, wallMat);

  // Upper & lower gilded brass cornice rings
  const corniceGeo = new THREE.TorusGeometry(5.52, 0.045, 10, 48);
  const corniceHigh = new THREE.Mesh(corniceGeo, materials.brass);
  corniceHigh.rotation.x = Math.PI / 2;
  corniceHigh.position.y = 3.2;
  const corniceLow = new THREE.Mesh(corniceGeo, materials.brassDark);
  corniceLow.rotation.x = Math.PI / 2;
  corniceLow.position.y = 0.16;
  group.add(corniceHigh, corniceLow);
  disposables.push(corniceGeo);

  // 10 radial walnut colonnade pillars with warm amber light sconces
  const colGeo = new THREE.CylinderGeometry(0.16, 0.19, 4.2, 12);
  const sconceGeo = new THREE.BoxGeometry(0.08, 0.45, 0.04);
  const sconceMat = new THREE.MeshBasicMaterial({color: 0xf6c968});
  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const x = Math.cos(a) * 5.25;
    const z = Math.sin(a) * 5.25;
    const col = new THREE.Mesh(colGeo, materials.walnut);
    col.position.set(x, 2.1, z);
    const sconce = new THREE.Mesh(sconceGeo, sconceMat);
    sconce.position.set(Math.cos(a) * 5.02, 1.85, Math.sin(a) * 5.02);
    sconce.lookAt(0, 1.85, 0);
    group.add(col, sconce);
  }
  disposables.push(colGeo, sconceGeo, sconceMat);

  // Dome cap overhead with warm golden skylight halo
  const domeGeo = new THREE.SphereGeometry(5.65, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2.2);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x0b1119,
    roughness: 0.9,
    metalness: 0.08,
    side: THREE.BackSide,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.y = 3.1;
  group.add(dome);
  disposables.push(domeGeo, domeMat);

  const skylightGeo = new THREE.RingGeometry(0.65, 1.35, 32);
  const skylightMat = new THREE.MeshBasicMaterial({
    color: 0xf4c76c,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
  });
  const skylight = new THREE.Mesh(skylightGeo, skylightMat);
  skylight.rotation.x = Math.PI / 2;
  skylight.position.y = 4.65;
  group.add(skylight);
  disposables.push(skylightGeo, skylightMat);

  return {group, disposables};
}

