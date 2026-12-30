import type RAPIER_NS from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import {
  auth,
  logOut,
  onAuthStateChanged,
  signInWithGoogle,
  type User,
} from '../lib/firebase';
import {
  fetchLeaderboard,
  fetchPlayerProfile,
  resetPlayerOnServer,
  syncPlayerToServer,
} from '../services/playerApi';
import type {
  CollectibleKind,
  GamePhase,
  HudState,
  LeaderboardEntry,
  PersistentSave,
  ProjectileKind,
  RunSnapshot,
  UpgradeId,
  VaultId,
} from '../types';
import {ProceduralAudio} from './audio';
import {
  SparkParticlePool,
  buildBumperPeg,
  buildCollectibleCoinMesh,
  buildProjectileMesh,
  buildVRVaultRotunda,
  buildVaultTable,
  buildVaultTarget,
  createVaultMaterials,
  type VaultTargetAssembly,
  type VaultVisualMaterials,
} from './models';
import {
  COLLECTIBLE_SPECS,
  DEFAULT_SAVE,
  FEVER_COST,
  FEVER_DURATION_SECONDS,
  PROJECTILE_SPECS,
  ROUND_DURATION_SECONDS,
  SAVE_STORAGE_KEY,
  VAULT_SPECS,
  calculateBumperBonus,
  calculateCollectibleReward,
  calculateVaultScore,
  canPurchaseUpgrade,
  canTransitionPhase,
  clamp,
  computeArcVelocity,
  createRunSnapshot,
  formatMoney,
  getActiveProjectileKind,
  getComboMultiplier,
  getMagnetPullStrength,
  getNextMagnetCost,
  getNextTierCost,
  mergePlayerSaves,
  pickCollectibleKind,
  sampleArcPoints,
  sanitizeSave,
} from './rules';
import {createProceduralTextures, type ProceduralTextureSet} from './textures';

type RapierBody = ReturnType<RAPIER_NS.World['createRigidBody']>;

interface ActiveProjectile {
  id: number;
  kind: ProjectileKind;
  mesh: THREE.Group;
  body: RapierBody;
  disposables: Array<{dispose: () => void}>;
  age: number;
  scored: boolean;
  missed: boolean;
  bumperHits: number;
  bumperCooldown: Map<number, number>;
  lastBounceSoundAt: number;
  grabbedByHand: number | null;
}

interface BumperNode {
  index: number;
  localPos: THREE.Vector3;
  group: THREE.Group;
  capMat: THREE.MeshStandardMaterial;
  flash: number;
  disposables: Array<{dispose: () => void}>;
}

interface CollectibleCoinNode {
  id: number;
  kind: CollectibleKind;
  group: THREE.Group;
  coinBody: THREE.Group;
  haloMesh: THREE.Mesh;
  baseLocalPos: THREE.Vector3;
  bobPhase: number;
  collected: boolean;
  respawnTimer: number;
  disposables: Array<{dispose: () => void}>;
}

interface HandTrackerState {
  prevTip: THREE.Vector3;
  tipPos: THREE.Vector3;
  tipVel: THREE.Vector3;
  hasSample: boolean;
  grabbedId: number | null;
}

const TABLE_WORLD_Y = 0.86;
const TABLE_WORLD_Z = -1.04;
const LAUNCH_LOCAL_POS = new THREE.Vector3(0, 0.085, 0.39);
const GRAVITY_Y = -9.81;
const MAX_ACTIVE_PROJECTILES = 14;
const ARC_DOT_COUNT = 16;
const COLLECTIBLE_RESPAWN_SECONDS = 1.65;
const COLLECTIBLE_SPOTS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-0.62, 0.27, 0.19),
  new THREE.Vector3(0.62, 0.27, 0.19),
  new THREE.Vector3(-0.46, 0.48, 0.02),
  new THREE.Vector3(0.46, 0.48, 0.02),
];

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class VaultGame extends xb.Script {
  private readonly onHudChange: (state: HudState) => void;
  private readonly audio = new ProceduralAudio();
  private readonly isSoftwareGl = detectSoftwareWebGL();

  private phase: GamePhase = 'title';
  private save: PersistentSave = {...DEFAULT_SAVE};

  // Run state
  private runEarned = 0;
  private timeRemaining = ROUND_DURATION_SECONDS;
  private streak = 0;
  private maxStreak = 0;
  private hits = 0;
  private throws = 0;
  private bumperHitsTotal = 0;
  private jackpotsTotal = 0;
  private coinsGrabbedInRun = 0;
  private feverRemaining = 0;
  private runSnapshot: RunSnapshot | null = null;
  private lastRewardText = '';
  private lastRewardSeq = 0;
  private throwCooldown = 0;
  private nextProjectileId = 1;
  private hudEmitAccum = 0;
  private elapsedClock = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private handTrackingActive = false;
  private vrMode = false;

  // Account & leaderboard state
  private playerName: string | null = null;
  private isSignedIn = false;
  private authBusy = false;
  private authError = '';
  private leaderboardOpen = false;
  private leaderboard: LeaderboardEntry[] = [];
  private leaderboardLoading = false;
  private authUnsubscribe: (() => void) | null = null;

  // Aim / charge state
  private aimLocalX = 0;
  private aimLocalZ = -0.38;
  private isCharging = false;
  private chargeRatio = 0.55;
  private chargeDir = 1;
  private readonly keysHeld = new Set<string>();
  private pointerActive = false;
  private inXRSession = false;

  // Scene graph & resources
  private textures!: ProceduralTextureSet;
  private materials!: VaultVisualMaterials;
  private tableOrigin = new THREE.Group();
  private roomBackdrop = new THREE.Group();
  private vrRotunda = new THREE.Group();
  private targets: VaultTargetAssembly[] = [];
  private bumpers: BumperNode[] = [];
  private projectiles: ActiveProjectile[] = [];
  private collectibles: CollectibleCoinNode[] = [];
  private showcaseGroup = new THREE.Group();
  private readyPreviewMesh: THREE.Group | null = null;
  private readyPreviewKind: ProjectileKind | null = null;
  private readyPreviewDisposables: Array<{dispose: () => void}> = [];
  private particles!: SparkParticlePool;
  private arcDots: THREE.Mesh[] = [];
  private aimReticle!: THREE.Mesh;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.PointLight;
  private spatialScoreCard: xb.UICard | null = null;
  private spatialCashText: xb.UIText | null = null;
  private spatialInfoText: xb.UIText | null = null;
  private spatialTimeBar: xb.UIProgress | null = null;

  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private readonly ownedDisposables: Array<{dispose: () => void}> = [];

  // Physics references
  private physicsMgr: xb.Physics | null = null;
  private staticBodies: RapierBody[] = [];

  // Hand tracking state (left=0, right=1)
  private readonly handStates: [HandTrackerState, HandTrackerState] = [
    {
      prevTip: new THREE.Vector3(),
      tipPos: new THREE.Vector3(),
      tipVel: new THREE.Vector3(),
      hasSample: false,
      grabbedId: null,
    },
    {
      prevTip: new THREE.Vector3(),
      tipPos: new THREE.Vector3(),
      tipVel: new THREE.Vector3(),
      hasSample: false,
      grabbedId: null,
    },
  ];

  // Bound DOM listeners
  private readonly boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
  private readonly boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
  private readonly boundPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
  private readonly boundPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
  private readonly boundPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
  private readonly boundWindowBlur = () => this.clearHeldInputs();
  private readonly boundVisibility = () => {
    if (document.hidden) this.clearHeldInputs();
  };

  constructor(onHudChange: (state: HudState) => void) {
    super();
    this.onHudChange = onHudChange;
    this.save = this.loadSave();
    this.audio.setMuted(this.save.muted);
  }

  private loadSave(): PersistentSave {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return {...DEFAULT_SAVE};
      return sanitizeSave(JSON.parse(raw));
    } catch {
      return {...DEFAULT_SAVE};
    }
  }

  private persistSave() {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.save));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  override init() {
    const renderer = xb.core.renderer;
    const scene = xb.core.scene;
    const isWebGL = renderer instanceof THREE.WebGLRenderer;
    const maxAniso =
      this.isSoftwareGl || !isWebGL
        ? 1
        : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Configure color pipeline & studio environment reflections
    if (isWebGL) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.setAttribute('data-testid', 'game-canvas');

      this.pmremGenerator = new THREE.PMREMGenerator(renderer);
      this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = this.envRT.texture;
    }

    // 3-point warm/cool luxury arcade lighting rig
    const hemi = new THREE.HemisphereLight(0xaec8e8, 0x261d14, 1.35);
    this.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffe6bd, 2.55);
    this.keyLight.position.set(2.4, 3.8, 2.2);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 10;
    this.keyLight.shadow.camera.left = -1.8;
    this.keyLight.shadow.camera.right = 1.8;
    this.keyLight.shadow.camera.top = 1.8;
    this.keyLight.shadow.camera.bottom = -1.8;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.add(this.keyLight);

    const fillLight = new THREE.DirectionalLight(0x76a8de, 0.85);
    fillLight.position.set(-2.6, 2.0, 1.2);
    this.add(fillLight);

    this.rimLight = new THREE.PointLight(0xf6c356, 3.2, 4.5, 2);
    this.rimLight.position.set(0, TABLE_WORLD_Y + 0.72, TABLE_WORLD_Z - 0.65);
    this.add(this.rimLight);

    // Procedural textures & PBR materials
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createVaultMaterials(this.textures, this.isSoftwareGl);

    // Grounded circular rug beneath the Vault Table (hidden automatically in AR passthrough)
    this.buildRoomBackdrop();
    this.add(this.roomBackdrop);

    // Immersive VR Vault Rotunda for Android XR VR mode & desktop VR toggle
    const rotundaBuild = buildVRVaultRotunda(this.materials, this.textures);
    this.vrRotunda = rotundaBuild.group;
    this.vrRotunda.visible = this.vrMode;
    this.add(this.vrRotunda);
    this.ownedDisposables.push(...rotundaBuild.disposables);

    // Main Table Root at ergonomic waist/desk height
    this.tableOrigin.position.set(0, TABLE_WORLD_Y, TABLE_WORLD_Z);
    this.add(this.tableOrigin);

    const tableBuild = buildVaultTable(this.materials, this.textures);
    this.tableOrigin.add(tableBuild.group);
    this.ownedDisposables.push(...tableBuild.disposables);

    // Build 3 Vault Chute / Crown Ring Targets
    const targetIds: VaultId[] = ['left', 'center', 'right'];
    for (const id of targetIds) {
      const target = buildVaultTarget(id, this.materials);
      this.tableOrigin.add(target.group);
      this.targets.push(target);
      this.ownedDisposables.push(...target.disposables);
    }

    // Build 5 Brass & Glass Bumper Pegs arranged in a rewarding ricochet diamond
    const bumperPositions = [
      new THREE.Vector3(-0.22, 0, -0.04),
      new THREE.Vector3(0.22, 0, -0.04),
      new THREE.Vector3(0, 0, -0.16),
      new THREE.Vector3(-0.4, 0, 0.08),
      new THREE.Vector3(0.4, 0, 0.08),
    ];
    bumperPositions.forEach((pos, idx) => {
      const peg = buildBumperPeg(pos, this.materials);
      this.tableOrigin.add(peg.group);
      this.bumpers.push({
        index: idx,
        localPos: pos.clone(),
        group: peg.group,
        capMat: peg.capMat,
        flash: 0,
        disposables: peg.disposables,
      });
      this.ownedDisposables.push(...peg.disposables);
    });

    // Decorative floating showcase treasures shown on Title & beside tray
    this.buildShowcaseProps();
    this.tableOrigin.add(this.showcaseGroup);

    // Floating grabbable collectible coins in 3D space
    this.buildCollectibleCoins();

    // Trajectory arc dots & aim landing ring
    this.buildTrajectoryPreview();

    // Zero-GC pooled spark particle system
    this.particles = new SparkParticlePool(140);
    this.tableOrigin.add(this.particles.mesh);

    // Refresh ready tray projectile
    this.syncReadyPreviewMesh();

    // Spatial XR Score Card positioned neatly behind the table back rail
    this.buildSpatialScoreCard();

    // Listen to Google sign-in state and sync with Cloud SQL backend
    this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
      void this.handleAuthChanged(user);
    });

    // Attach desktop input listeners
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('blur', this.boundWindowBlur);
    document.addEventListener('visibilitychange', this.boundVisibility);

    this.applyCameraForPhase(1.0);
    if (window.location.search.includes('autostart=1')) {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.syncReadyPreviewMesh();
    }
    this.emitHud();
  }

  private buildRoomBackdrop() {
    // Clean circular emerald-and-brass floor rug grounded directly beneath the table
    // so it harmonizes naturally with the sunlit XR Blocks living room simulator.
    const rugGeo = new THREE.CylinderGeometry(1.08, 1.12, 0.014, 48);
    const rugMat = new THREE.MeshStandardMaterial({
      color: 0x162b26,
      roughness: 0.94,
      metalness: 0.0,
    });
    const rug = new THREE.Mesh(rugGeo, rugMat);
    rug.position.set(0, 0.007, TABLE_WORLD_Z - 0.04);
    rug.receiveShadow = true;
    const rugRimGeo = new THREE.TorusGeometry(1.08, 0.015, 8, 56);
    const rugRim = new THREE.Mesh(rugRimGeo, this.materials.brassDark);
    rugRim.rotation.x = Math.PI / 2;
    rugRim.position.set(0, 0.012, TABLE_WORLD_Z - 0.04);
    this.roomBackdrop.add(rug, rugRim);
    this.ownedDisposables.push(rugGeo, rugMat, rugRimGeo);
  }

  private buildShowcaseProps() {
    // Stacks of decorative brass coins near the side corners
    const coinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.009, 20);
    const stackSpots = [
      {x: -0.58, z: 0.18, h: 6},
      {x: -0.52, z: 0.25, h: 4},
      {x: 0.56, z: 0.2, h: 5},
      {x: 0.5, z: 0.27, h: 3},
    ];
    for (const s of stackSpots) {
      for (let i = 0; i < s.h; i++) {
        const c = new THREE.Mesh(coinGeo, this.materials.brass);
        c.position.set(
          s.x + (Math.random() - 0.5) * 0.005,
          0.0045 + i * 0.009,
          s.z + (Math.random() - 0.5) * 0.005,
        );
        c.castShadow = true;
        this.showcaseGroup.add(c);
      }
    }
    this.ownedDisposables.push(coinGeo);

    // Hero floating crystal gem & spinning star positioned wide outside the side rails
    // so all three multiplier badges (×2, ×5, ×3) remain 100% crisp and unobstructed.
    const gemBuild = buildProjectileMesh('gem', this.materials);
    gemBuild.group.scale.setScalar(1.45);
    gemBuild.group.position.set(-0.62, 0.28, 0.12);
    gemBuild.group.name = 'ShowcaseGem';
    const starBuild = buildProjectileMesh('star', this.materials);
    starBuild.group.scale.setScalar(1.38);
    starBuild.group.position.set(0.62, 0.28, 0.12);
    starBuild.group.name = 'ShowcaseStar';
    this.showcaseGroup.add(gemBuild.group, starBuild.group);
    this.ownedDisposables.push(...gemBuild.disposables, ...starBuild.disposables);
  }

  private buildCollectibleCoins() {
    this.disposeCollectibles();
    COLLECTIBLE_SPOTS.forEach((spot, index) => {
      const kind: CollectibleKind =
        index === 2 ? 'emerald' : index === 3 ? 'crown' : 'gold';
      const build = buildCollectibleCoinMesh(kind, this.materials);
      build.group.position.copy(spot);
      build.group.name = `CollectibleCoin_${index}`;
      build.group.userData.collectibleId = index;
      build.group.xb = {manipulation: true};
      build.group.traverse((child) => {
        child.userData.collectibleId = index;
      });
      this.tableOrigin.add(build.group);
      this.collectibles.push({
        id: index,
        kind,
        group: build.group,
        coinBody: build.coinBody,
        haloMesh: build.haloMesh,
        baseLocalPos: spot.clone(),
        bobPhase: index * 1.45,
        collected: false,
        respawnTimer: 0,
        disposables: build.disposables,
      });
    });
  }

  private disposeCollectibles() {
    for (const c of this.collectibles) {
      this.tableOrigin.remove(c.group);
      c.disposables.forEach((d) => d.dispose());
    }
    this.collectibles = [];
  }

  private resetCollectibleVisuals() {
    for (const c of this.collectibles) {
      c.collected = false;
      c.respawnTimer = 0;
      c.group.position.copy(c.baseLocalPos);
      c.group.visible = true;
    }
  }

  private respawnCollectible(node: CollectibleCoinNode) {
    const nextKind = pickCollectibleKind(Math.random());
    this.tableOrigin.remove(node.group);
    node.disposables.forEach((d) => d.dispose());

    const build = buildCollectibleCoinMesh(nextKind, this.materials);
    build.group.position.copy(node.baseLocalPos);
    build.group.name = `CollectibleCoin_${node.id}`;
    build.group.userData.collectibleId = node.id;
    build.group.xb = {manipulation: true};
    build.group.traverse((child) => {
      child.userData.collectibleId = node.id;
    });
    this.tableOrigin.add(build.group);

    node.kind = nextKind;
    node.group = build.group;
    node.coinBody = build.coinBody;
    node.haloMesh = build.haloMesh;
    node.disposables = build.disposables;
    node.collected = false;
    node.respawnTimer = 0;
  }

  private collectCoin(node: CollectibleCoinNode) {
    if (this.phase !== 'playing' || node.collected) return;
    node.collected = true;
    node.respawnTimer = COLLECTIBLE_RESPAWN_SECONDS;
    node.group.visible = false;

    const spec = COLLECTIBLE_SPECS[node.kind];
    const reward = calculateCollectibleReward(node.kind, this.feverRemaining);
    this.save.coinsGrabbed += 1;
    this.coinsGrabbedInRun += 1;
    this.save.totalBank += reward;
    this.runEarned += reward;

    this.trauma = Math.min(1, this.trauma + (node.kind === 'crown' ? 0.3 : 0.12));
    this.audio.playScore(node.kind === 'crown', this.streak + 1);
    this.particles.burst(
      node.baseLocalPos,
      node.kind === 'crown' ? 24 : 14,
      spec.colorHex,
      node.kind === 'crown' ? 2.0 : 1.35,
    );
    this.pushRewardCallout(`+${formatMoney(reward)} GRAB`);
    this.persistSave();
    this.syncToCloud('grab', reward, spec.label);
    this.emitHud();
  }

  private buildTrajectoryPreview() {
    const dotGeo = new THREE.SphereGeometry(0.011, 10, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xfad26a,
      transparent: true,
      opacity: 0.85,
    });
    this.ownedDisposables.push(dotGeo, dotMat);

    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      const dot = new THREE.Mesh(dotGeo, dotMat);
      const fade = 1 - i / (ARC_DOT_COUNT + 4);
      dot.scale.setScalar(0.6 + fade * 0.65);
      dot.visible = false;
      this.tableOrigin.add(dot);
      this.arcDots.push(dot);
    }

    const retGeo = new THREE.RingGeometry(0.055, 0.072, 32);
    const retMat = new THREE.MeshBasicMaterial({
      color: 0xffd75e,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.aimReticle = new THREE.Mesh(retGeo, retMat);
    this.aimReticle.rotation.x = -Math.PI / 2;
    this.aimReticle.visible = false;
    this.tableOrigin.add(this.aimReticle);
    this.ownedDisposables.push(retGeo, retMat);
  }

  private buildSpatialScoreCard() {
    this.spatialCashText = new xb.UIText({
      text: '$0',
      style: {fontSize: 44, fontWeight: 'bold', color: '#ffd76a'},
    });
    this.spatialInfoText = new xb.UIText({
      text: 'Streak 0 · ×1.0',
      style: {fontSize: 20, color: '#d7e3ee'},
    });
    this.spatialTimeBar = new xb.UIProgress({
      ariaLabel: 'Round Timer',
      min: 0,
      max: ROUND_DURATION_SECONDS,
      value: ROUND_DURATION_SECONDS,
    });

    this.spatialScoreCard = new xb.UICard({
      size: {width: 0.68, height: 'auto'},
      style: {
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        padding: 18,
        borderRadius: 20,
        backgroundColor: 'rgba(12, 22, 30, 0.88)',
        borderWidth: 2,
        borderColor: 'rgba(234, 187, 84, 0.62)',
      },
      children: [this.spatialCashText, this.spatialInfoText, this.spatialTimeBar],
    });
    this.spatialScoreCard.position.set(0, TABLE_WORLD_Y + 0.66, TABLE_WORLD_Z - 0.62);
    this.spatialScoreCard.visible = false;
    this.add(this.spatialScoreCard);
  }

  override initPhysics(physics: xb.Physics) {
    this.physicsMgr = physics;
    const R = physics.RAPIER as unknown as typeof RAPIER_NS;
    const world = physics.blendedWorld as unknown as RAPIER_NS.World;

    // Static floor collider for table bed
    const bedBody = world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(0, TABLE_WORLD_Y - 0.02, TABLE_WORLD_Z - 0.04),
    );
    world.createCollider(
      R.ColliderDesc.cuboid(0.69, 0.02, 0.56).setRestitution(0.32).setFriction(0.55),
      bedBody,
    );
    this.staticBodies.push(bedBody);

    // Side & back walls to bounce bank shots playfully
    const walls = [
      {x: -0.72, y: 0.06, z: -0.04, hx: 0.04, hy: 0.14, hz: 0.63},
      {x: 0.72, y: 0.06, z: -0.04, hx: 0.04, hy: 0.14, hz: 0.63},
      {x: 0, y: 0.1, z: -0.625, hx: 0.76, hy: 0.18, hz: 0.045},
    ];
    for (const w of walls) {
      const wb = world.createRigidBody(
        R.RigidBodyDesc.fixed().setTranslation(w.x, TABLE_WORLD_Y + w.y, TABLE_WORLD_Z + w.z),
      );
      world.createCollider(
        R.ColliderDesc.cuboid(w.hx, w.hy, w.hz).setRestitution(0.65).setFriction(0.25),
        wb,
      );
      this.staticBodies.push(wb);
    }

    // Bumper peg cylinder colliders
    for (const b of this.bumpers) {
      const bp = world.createRigidBody(
        R.RigidBodyDesc.fixed().setTranslation(
          b.localPos.x,
          TABLE_WORLD_Y + 0.05,
          TABLE_WORLD_Z + b.localPos.z,
        ),
      );
      world.createCollider(
        R.ColliderDesc.cylinder(0.055, 0.048).setRestitution(0.95).setFriction(0.1),
        bp,
      );
      this.staticBodies.push(bp);
    }
  }

  override onXRSessionStarted() {
    this.inXRSession = true;
    const isOpaqueVR = this.vrMode || xb.core.environmentBlendMode === 'opaque';
    this.vrRotunda.visible = isOpaqueVR;
    this.roomBackdrop.visible = !isOpaqueVR;
    xb.core.scene.background = isOpaqueVR ? new THREE.Color(0x0b1119) : null;
    xb.core.scene.fog = null;
    if (this.spatialScoreCard) this.spatialScoreCard.visible = this.phase === 'playing';
  }

  override onXRSessionEnded() {
    this.inXRSession = false;
    this.vrRotunda.visible = this.vrMode;
    this.roomBackdrop.visible = !this.vrMode;
    xb.core.scene.background = this.vrMode ? new THREE.Color(0x0b1119) : null;
    if (this.spatialScoreCard) this.spatialScoreCard.visible = false;
  }

  // --- Account & Cloud Sync ---

  private async handleAuthChanged(user: User | null) {
    if (!user) {
      this.isSignedIn = false;
      this.playerName = null;
      this.emitHud();
      return;
    }
    this.isSignedIn = true;
    this.playerName = user.displayName || user.email?.split('@')[0] || 'Player';
    this.authError = '';
    this.emitHud();

    try {
      const profile = await fetchPlayerProfile();
      const merged = mergePlayerSaves(this.save, profile.player);
      const localWasAhead =
        merged.totalBank > profile.player.totalBank ||
        merged.bestRun > profile.player.bestRun ||
        merged.bestStreak > profile.player.bestStreak ||
        merged.coinsGrabbed > profile.player.coinsGrabbed ||
        merged.tierLevel > profile.player.tierLevel ||
        merged.magnetLevel > profile.player.magnetLevel;
      this.save = merged;
      this.leaderboard = profile.leaderboard;
      this.persistSave();
      this.syncReadyPreviewMesh();
      if (localWasAhead) {
        await syncPlayerToServer({save: this.save});
      }
      this.emitHud();
    } catch {
      this.authError = 'Progress saved locally for now.';
      this.emitHud();
    }
  }

  private syncToCloud(
    eventType?: 'grab' | 'vault' | 'bumper' | 'round_end' | 'upgrade',
    eventAmount?: number,
    eventLabel?: string,
  ) {
    if (!this.isSignedIn) return;
    void syncPlayerToServer({
      save: this.save,
      eventType,
      eventAmount,
      eventLabel,
    }).catch(() => {
      // Non-blocking: localStorage keeps play smooth offline
    });
  }

  async signIn() {
    if (this.authBusy) return;
    this.authBusy = true;
    this.authError = '';
    this.emitHud();
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as {code: unknown}).code)
          : '';
      this.authError =
        code === 'auth/popup-closed-by-user'
          ? ''
          : 'Sign-in could not complete. Please try again.';
    } finally {
      this.authBusy = false;
      this.emitHud();
    }
  }

  async signOut() {
    if (this.authBusy) return;
    this.authBusy = true;
    this.authError = '';
    this.emitHud();
    try {
      await logOut();
    } finally {
      this.authBusy = false;
      this.emitHud();
    }
  }

  async openLeaderboard() {
    this.leaderboardOpen = true;
    this.leaderboardLoading = true;
    this.emitHud();
    try {
      this.leaderboard = await fetchLeaderboard();
    } catch {
      // Keep last known rows
    } finally {
      this.leaderboardLoading = false;
      this.emitHud();
    }
  }

  closeLeaderboard() {
    this.leaderboardOpen = false;
    this.emitHud();
  }

  toggleVrMode() {
    this.vrMode = !this.vrMode;
    this.vrRotunda.visible = this.vrMode;
    this.roomBackdrop.visible = !this.vrMode;
    if (this.vrMode) {
      xb.core.scene.background = new THREE.Color(0x0b1119);
      xb.core.transition?.toVR({color: 0x0b1119});
      this.pushRewardCallout('VR VAULT MODE');
    } else {
      xb.core.scene.background = null;
      xb.core.transition?.toAR();
      this.pushRewardCallout('AR ROOM MODE');
    }
    this.emitHud();
  }

  // --- Public UI / State API ---

  startGame() {
    this.audio.unlock();
    if (this.phase === 'playing') return;
    if (!canTransitionPhase(this.phase, 'playing')) return;

    this.clearProjectiles();
    this.resetCollectibleVisuals();
    this.runEarned = 0;
    this.timeRemaining = ROUND_DURATION_SECONDS;
    this.streak = 0;
    this.maxStreak = 0;
    this.hits = 0;
    this.throws = 0;
    this.bumperHitsTotal = 0;
    this.jackpotsTotal = 0;
    this.coinsGrabbedInRun = 0;
    this.feverRemaining = 0;
    this.runSnapshot = null;
    this.lastRewardText = '';
    this.isCharging = false;
    this.chargeRatio = 0.55;
    this.leaderboardOpen = false;
    this.clearHeldInputs();

    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.syncReadyPreviewMesh();
    this.emitHud();
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      document.body.dataset.state = 'paused';
      this.clearHeldInputs();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.emitHud();
    }
  }

  returnToTitle() {
    this.clearProjectiles();
    this.clearHeldInputs();
    this.phase = 'title';
    this.feverRemaining = 0;
    document.body.dataset.state = 'title';
    this.emitHud();
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    this.persistSave();
    this.emitHud();
  }

  resetBankroll() {
    this.save = {...DEFAULT_SAVE, muted: this.save.muted};
    this.persistSave();
    if (this.isSignedIn) {
      void resetPlayerOnServer().catch(() => {
        // Ignore offline reset failure
      });
    }
    this.syncReadyPreviewMesh();
    this.emitHud();
  }

  purchaseUpgrade(id: UpgradeId): boolean {
    this.audio.unlock();
    if (this.phase !== 'playing') return false;
    if (
      !canPurchaseUpgrade(
        id,
        this.save.totalBank,
        this.save.tierLevel,
        this.save.magnetLevel,
        this.feverRemaining,
      )
    ) {
      return false;
    }

    let upgradeLabel = '';
    let upgradeCost = 0;
    if (id === 'tier') {
      const cost = getNextTierCost(this.save.tierLevel);
      if (cost === null) return false;
      this.save.totalBank -= cost;
      this.save.tierLevel += 1;
      upgradeCost = cost;
      upgradeLabel = this.save.tierLevel === 1 ? 'Gold Ingots' : 'Emerald Gems';
      this.audio.playUpgrade();
      this.pushRewardCallout(
        this.save.tierLevel === 1 ? 'GOLD INGOTS!' : 'EMERALD GEMS!',
      );
      this.syncReadyPreviewMesh();
    } else if (id === 'magnet') {
      const cost = getNextMagnetCost(this.save.magnetLevel);
      if (cost === null) return false;
      this.save.totalBank -= cost;
      this.save.magnetLevel += 1;
      upgradeCost = cost;
      upgradeLabel = `Magnet Lv.${this.save.magnetLevel}`;
      this.audio.playUpgrade();
      this.pushRewardCallout(`MAGNET LV.${this.save.magnetLevel}!`);
    } else if (id === 'fever') {
      this.save.totalBank -= FEVER_COST;
      this.feverRemaining = FEVER_DURATION_SECONDS;
      upgradeCost = FEVER_COST;
      upgradeLabel = 'Golden Rush 2x';
      this.audio.playFeverStart();
      this.pushRewardCallout('2× GOLDEN RUSH!');
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.particles.burst(
        _tmpVecA.set(0, 0.25, -0.3),
        32,
        0xffd75e,
        2.1,
      );
      this.syncReadyPreviewMesh();
    }

    this.persistSave();
    this.syncToCloud('upgrade', -upgradeCost, upgradeLabel);
    this.emitHud();
    return true;
  }

  private pushRewardCallout(text: string) {
    this.lastRewardText = text;
    this.lastRewardSeq += 1;
  }

  private clearHeldInputs() {
    this.keysHeld.clear();
    this.isCharging = false;
  }

  // --- Projectile Management ---

  private getCurrentSpawnKind(): ProjectileKind {
    return getActiveProjectileKind(
      this.save.tierLevel,
      this.streak,
      this.feverRemaining > 0,
      this.throws,
    );
  }

  private syncReadyPreviewMesh() {
    const nextKind = this.getCurrentSpawnKind();
    if (this.readyPreviewKind === nextKind && this.readyPreviewMesh) return;

    if (this.readyPreviewMesh) {
      this.tableOrigin.remove(this.readyPreviewMesh);
      this.readyPreviewDisposables.forEach((d) => d.dispose());
      this.readyPreviewDisposables = [];
      this.readyPreviewMesh = null;
    }

    const build = buildProjectileMesh(nextKind, this.materials);
    build.group.position.copy(LAUNCH_LOCAL_POS);
    this.tableOrigin.add(build.group);
    this.readyPreviewMesh = build.group;
    this.readyPreviewDisposables = build.disposables;
    this.readyPreviewKind = nextKind;
  }

  private spawnProjectile(
    kind: ProjectileKind,
    localPos: THREE.Vector3,
    linearVel: THREE.Vector3,
    angVel?: THREE.Vector3,
  ): ActiveProjectile | null {
    if (!this.physicsMgr) return null;

    while (this.projectiles.length >= MAX_ACTIVE_PROJECTILES) {
      const oldest = this.projectiles.shift();
      if (oldest) this.removeProjectileResources(oldest);
    }

    const R = this.physicsMgr.RAPIER as unknown as typeof RAPIER_NS;
    const world = this.physicsMgr.blendedWorld as unknown as RAPIER_NS.World;
    const spec = PROJECTILE_SPECS[kind];
    const build = buildProjectileMesh(kind, this.materials);
    const worldX = localPos.x;
    const worldY = TABLE_WORLD_Y + localPos.y;
    const worldZ = TABLE_WORLD_Z + localPos.z;
    build.group.position.set(localPos.x, localPos.y, localPos.z);
    this.tableOrigin.add(build.group);

    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(worldX, worldY, worldZ)
        .setLinvel(linearVel.x, linearVel.y, linearVel.z)
        .setAngvel(
          angVel
            ? {x: angVel.x, y: angVel.y, z: angVel.z}
            : {x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 5, z: -6},
        )
        .setLinearDamping(0.18)
        .setAngularDamping(0.35),
    );

    let colliderDesc: RAPIER_NS.ColliderDesc;
    if (kind === 'ingot') {
      colliderDesc = R.ColliderDesc.cuboid(0.044, 0.021, 0.026);
    } else if (kind === 'coin' || kind === 'star') {
      colliderDesc = R.ColliderDesc.cylinder(0.011, spec.radius * 0.96);
    } else {
      colliderDesc = R.ColliderDesc.ball(spec.radius * 0.95);
    }
    colliderDesc
      .setDensity(spec.mass * 300)
      .setRestitution(spec.restitution)
      .setFriction(spec.friction);
    world.createCollider(colliderDesc, body);

    const proj: ActiveProjectile = {
      id: this.nextProjectileId++,
      kind,
      mesh: build.group,
      body,
      disposables: build.disposables,
      age: 0,
      scored: false,
      missed: false,
      bumperHits: 0,
      bumperCooldown: new Map(),
      lastBounceSoundAt: 0,
      grabbedByHand: null,
    };
    this.projectiles.push(proj);
    return proj;
  }

  private removeProjectileResources(p: ActiveProjectile) {
    this.tableOrigin.remove(p.mesh);
    p.disposables.forEach((d) => d.dispose());
    if (this.physicsMgr) {
      this.physicsMgr.blendedWorld.removeRigidBody(p.body);
    }
  }

  private clearProjectiles() {
    for (const p of this.projectiles) {
      this.removeProjectileResources(p);
    }
    this.projectiles = [];
    this.handStates[0].grabbedId = null;
    this.handStates[1].grabbedId = null;
  }

  private getCurrentAimVelocity(targetOut?: THREE.Vector3): {
    origin: THREE.Vector3;
    target: THREE.Vector3;
    vel: THREE.Vector3;
    flightTime: number;
  } {
    const origin = _tmpVecA.copy(LAUNCH_LOCAL_POS);
    const targetZ = this.aimLocalZ;
    // Match height subtly when aiming at the elevated center Crown Jackpot Ring
    const distToCenter = Math.hypot(
      this.aimLocalX - VAULT_SPECS.center.position.x,
      targetZ - VAULT_SPECS.center.position.z,
    );
    const targetY = distToCenter < 0.2 ? VAULT_SPECS.center.position.y : 0.08;
    const target = targetOut
      ? targetOut.set(this.aimLocalX, targetY, targetZ)
      : _tmpVecB.set(this.aimLocalX, targetY, targetZ);

    // Subtle charge modulation keeps quick taps accurate while held charges fly higher/crisper
    const flightTime = clamp(0.68 - this.chargeRatio * 0.2, 0.44, 0.72);
    const v = computeArcVelocity(origin, target, flightTime, GRAVITY_Y);
    const vel = _tmpVecC.set(v.x, v.y, v.z);
    return {origin, target, vel, flightTime};
  }

  launchAimedThrow() {
    if (this.phase !== 'playing' || this.throwCooldown > 0) return;
    this.audio.unlock();
    const kind = this.getCurrentSpawnKind();
    const {origin, vel} = this.getCurrentAimVelocity();
    const spawned = this.spawnProjectile(kind, origin, vel);
    if (!spawned) return;

    this.throws += 1;
    this.throwCooldown = 0.22;
    this.audio.playLaunch(this.chargeRatio);
    this.particles.burst(origin, 5, PROJECTILE_SPECS[kind].accentColor, 0.75);
    this.syncReadyPreviewMesh();
    this.emitHud();
  }

  // --- Input Handlers ---

  private handleKeyDown(e: KeyboardEvent) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (this.phase === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      this.togglePause();
      return;
    }
    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (e.code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.phase = 'gameover';
      this.startGame();
      return;
    }

    if (this.phase !== 'playing') return;

    this.keysHeld.add(e.code);

    if (e.code === 'Digit1') this.purchaseUpgrade('tier');
    if (e.code === 'Digit2') this.purchaseUpgrade('magnet');
    if (e.code === 'Digit3') this.purchaseUpgrade('fever');

    if (e.code === 'Space' && !e.repeat) {
      this.isCharging = true;
      this.chargeRatio = 0.5;
      this.chargeDir = 1;
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keysHeld.delete(e.code);
    if (e.code === 'Space' && this.phase === 'playing' && this.isCharging) {
      this.isCharging = false;
      this.launchAimedThrow();
    }
  }

  private handlePointerMove(e: PointerEvent) {
    this.pointerActive = true;
    const domEl = xb.core.renderer.domElement;
    if (!domEl) return;
    const rect = domEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    // Map horizontal viewport to table width & vertical to depth across the 3 vaults
    this.aimLocalX = (nx - 0.5) * 1.18;
    this.aimLocalZ = -0.5 + ny * 0.42;
    this.aimLocalX = clamp(this.aimLocalX, -0.56, 0.56);
    this.aimLocalZ = clamp(this.aimLocalZ, -0.48, -0.14);
  }

  private findCollectibleAtPointer(e: PointerEvent): CollectibleCoinNode | null {
    const cam = xb.core.camera;
    const domEl = xb.core.renderer.domElement;
    if (!cam || !domEl) return null;
    const activeGroups = this.collectibles
      .filter((c) => !c.collected && c.group.visible)
      .map((c) => c.group);
    if (activeGroups.length === 0) return null;

    const rect = domEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _tmpNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    _raycaster.setFromCamera(_tmpNdc, cam);
    const hits = _raycaster.intersectObjects(activeGroups, true);
    if (hits.length === 0) return null;
    const id = hits[0].object.userData.collectibleId;
    if (typeof id !== 'number') return null;
    return this.collectibles.find((c) => c.id === id) ?? null;
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.phase !== 'playing' || this.leaderboardOpen) return;
    // Ignore clicks on DOM HUD buttons
    if ((e.target as HTMLElement | null)?.closest('button, [data-ui="true"]')) return;
    this.audio.unlock();
    const hitCoin = this.findCollectibleAtPointer(e);
    if (hitCoin) {
      this.collectCoin(hitCoin);
      return;
    }
    this.handlePointerMove(e);
    this.isCharging = true;
    this.chargeRatio = 0.55;
    this.chargeDir = 1;
  }

  private handlePointerUp(e: PointerEvent) {
    if (this.phase !== 'playing' || !this.isCharging) return;
    if ((e.target as HTMLElement | null)?.closest('button, [data-ui="true"]')) {
      this.isCharging = false;
      return;
    }
    this.isCharging = false;
    this.launchAimedThrow();
  }

  // --- XR Blocks Lifecycle Updates ---

  override onObjectSelectStart(event: xb.SelectEvent) {
    if (this.phase !== 'playing') return;
    let obj: THREE.Object3D | null = event.target ?? null;
    while (obj) {
      if (typeof obj.userData.collectibleId === 'number') {
        const node = this.collectibles.find(
          (c) => c.id === obj!.userData.collectibleId,
        );
        if (node && !node.collected) {
          event.stopPropagation();
          event.stopGlobalPropagation();
          this.collectCoin(node);
          return;
        }
      }
      obj = obj.parent;
    }
  }

  override onSelectEnd() {
    // Allow XR ray select/pinch away from hands/tray to toss cleanly
    if (this.phase === 'playing' && !this.inXRSession) return;
    if (this.phase === 'playing' && this.handStates[0].grabbedId === null && this.handStates[1].grabbedId === null) {
      this.launchAimedThrow();
    }
  }

  override physicsStep() {
    if (this.phase === 'paused') return;

    const dt = Math.min(xb.getDeltaTime(), 0.05);
    const magnetPull = getMagnetPullStrength(this.save.magnetLevel);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.grabbedByHand !== null) continue;

      const t = p.body.translation();
      const r = p.body.rotation();
      const localX = t.x;
      const localY = t.y - TABLE_WORLD_Y;
      const localZ = t.z - TABLE_WORLD_Z;

      p.mesh.position.set(localX, localY, localZ);
      _tmpQuat.set(r.x, r.y, r.z, r.w);
      p.mesh.quaternion.copy(_tmpQuat);

      p.age += dt;

      // Update per-bumper cooldowns
      for (const [key, val] of p.bumperCooldown.entries()) {
        if (val - dt <= 0) p.bumperCooldown.delete(key);
        else p.bumperCooldown.set(key, val - dt);
      }

      // Apply subtle Vault Magnet attraction when upgraded and airborne toward back half
      if (magnetPull > 0 && !p.scored && !p.missed && localZ < 0.05 && localY > 0.02) {
        let nearest = VAULT_SPECS.center;
        let bestDist = Infinity;
        for (const id of ['center', 'left', 'right'] as VaultId[]) {
          const v = VAULT_SPECS[id];
          const d = Math.hypot(localX - v.position.x, localZ - v.position.z);
          if (d < bestDist) {
            bestDist = d;
            nearest = v;
          }
        }
        if (bestDist < 0.55 && bestDist > 0.03) {
          const inv = 1 / bestDist;
          p.body.applyImpulse(
            {
              x: (nearest.position.x - localX) * inv * magnetPull * 0.012,
              y: 0,
              z: (nearest.position.z - localZ) * inv * magnetPull * 0.012,
            },
            true,
          );
        }
      }

      // Subtle bounce clink audio
      const lv = p.body.linvel();
      const spd = Math.hypot(lv.x, lv.y, lv.z);
      if (
        localY < 0.055 &&
        Math.abs(lv.y) > 0.9 &&
        p.age - p.lastBounceSoundAt > 0.14
      ) {
        p.lastBounceSoundAt = p.age;
        this.audio.playCoinBounce(spd);
      }

      // Bumper peg hit detection & bank-shot cash bonus
      if (!p.scored && p.age < 5) {
        for (const b of this.bumpers) {
          if (p.bumperCooldown.has(b.index)) continue;
          const dist = Math.hypot(localX - b.localPos.x, localZ - b.localPos.z);
          if (dist < 0.102 && localY < 0.16 && localY > -0.02) {
            p.bumperCooldown.set(b.index, 0.28);
            const bonus = calculateBumperBonus(p.bumperHits, this.feverRemaining);
            p.bumperHits += 1;
            b.flash = 1.0;
            this.audio.playBumper(this.streak + p.bumperHits);
            this.particles.burst(
              _tmpVecA.set(b.localPos.x, 0.09, b.localPos.z),
              8,
              0xffd25a,
              1.1,
            );
            if (bonus > 0 && this.phase === 'playing') {
              this.runEarned += bonus;
              this.save.totalBank += bonus;
              this.bumperHitsTotal += 1;
              this.pushRewardCallout(`+${formatMoney(bonus)} BANK`);
              this.emitHud();
            }
          }
        }
      }

      // Vault target scoring check
      if (!p.scored && !p.missed && this.phase === 'playing') {
        for (const target of this.targets) {
          const spec = VAULT_SPECS[target.id];
          const dx = localX - target.group.position.x;
          const dy = localY - target.group.position.y;
          const dz = localZ - target.group.position.z;
          const radial = Math.hypot(dx, dz);

          const caughtCenter =
            target.id === 'center'
              ? radial < spec.catchRadius && Math.abs(dy) < 0.14
              : radial < spec.catchRadius && localY > -0.04 && localY < 0.16;

          if (caughtCenter) {
            this.handleVaultScore(p, target);
            break;
          }
        }
      }

      // Cleanup fell-off / settled / expired projectiles
      const fellOff = localY < -0.35 || localZ > 0.78 || Math.abs(localX) > 1.2;
      if (fellOff || p.scored || p.age > 5.5) {
        if (!p.scored && !p.missed && this.phase === 'playing' && (fellOff || p.age > 4.2)) {
          p.missed = true;
          this.streak = 0;
          this.audio.playMiss();
          this.emitHud();
        }
        this.removeProjectileResources(p);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private handleVaultScore(p: ActiveProjectile, target: VaultTargetAssembly) {
    p.scored = true;
    const res = calculateVaultScore(
      p.kind,
      target.id,
      this.streak,
      this.feverRemaining,
    );

    this.streak = res.newStreak;
    if (this.streak > this.maxStreak) this.maxStreak = this.streak;
    this.hits += 1;
    if (res.isJackpot) this.jackpotsTotal += 1;
    this.runEarned += res.totalAward;
    this.save.totalBank += res.totalAward;

    target.flash = 1.0;
    this.hitstopTimer = res.isJackpot ? 0.045 : 0.025;
    this.trauma = Math.min(1, this.trauma + (res.isJackpot ? 0.45 : 0.18));

    const burstColor = res.isJackpot ? 0xffd75e : VAULT_SPECS[target.id].colorHex;
    this.particles.burst(
      target.group.position,
      res.isJackpot ? 28 : 14,
      burstColor,
      res.isJackpot ? 2.2 : 1.45,
    );

    this.audio.playScore(res.isJackpot, this.streak);
    if (res.triggeredFever) {
      this.feverRemaining = FEVER_DURATION_SECONDS;
      this.audio.playFeverStart();
      this.pushRewardCallout(`+${formatMoney(res.totalAward)} · RUSH!`);
    } else if (res.isJackpot) {
      this.pushRewardCallout(`JACKPOT +${formatMoney(res.totalAward)}!`);
    } else {
      this.pushRewardCallout(`+${formatMoney(res.totalAward)}`);
    }

    this.persistSave();
    this.syncToCloud('vault', res.totalAward, VAULT_SPECS[target.id].label);
    this.syncReadyPreviewMesh();
    this.emitHud();
  }

  private updateHandTracking(dt: number) {
    const hands = xb.user.hands;
    if (!hands) {
      this.handTrackingActive = false;
      return;
    }

    let anyActive = false;
    for (let handIndex = 0; handIndex < 2; handIndex++) {
      const tip = hands.getIndexTip(handIndex);
      const state = this.handStates[handIndex];
      if (!tip) {
        state.hasSample = false;
        continue;
      }

      anyActive = true;
      tip.getWorldPosition(state.tipPos);
      if (state.hasSample && dt > 0.001) {
        state.tipVel.subVectors(state.tipPos, state.prevTip).divideScalar(dt);
      } else {
        state.tipVel.set(0, 0, 0);
      }
      state.prevTip.copy(state.tipPos);
      state.hasSample = true;

      const thumb = hands.getThumbTip(handIndex);
      let isPinching = xb.user.isSelecting(handIndex);
      if (thumb) {
        thumb.getWorldPosition(_tmpVecA);
        if (_tmpVecA.distanceTo(state.tipPos) < 0.036) isPinching = true;
      }

      // Direct Grab & Toss on the ready tray treasure + Grabbing Floating Collectible Coins
      if (this.phase === 'playing') {
        const localTipX = state.tipPos.x;
        const localTipY = state.tipPos.y - TABLE_WORLD_Y;
        const localTipZ = state.tipPos.z - TABLE_WORLD_Z;

        // Touch or pinch near any floating collectible coin to grab & bank it immediately
        for (const coin of this.collectibles) {
          if (coin.collected || !coin.group.visible) continue;
          const distToCoin = coin.group.position.distanceTo(
            _tmpVecB.set(localTipX, localTipY, localTipZ),
          );
          if (distToCoin < (isPinching ? 0.14 : 0.105)) {
            this.collectCoin(coin);
          }
        }

        if (isPinching && state.grabbedId === null) {
          const distToTray = Math.hypot(
            localTipX - LAUNCH_LOCAL_POS.x,
            localTipY - LAUNCH_LOCAL_POS.y,
            localTipZ - LAUNCH_LOCAL_POS.z,
          );
          if (distToTray < 0.16 && this.throwCooldown <= 0) {
            const kind = this.getCurrentSpawnKind();
            const spawned = this.spawnProjectile(
              kind,
              _tmpVecB.set(localTipX, localTipY, localTipZ),
              _tmpVecC.set(0, 0, 0),
            );
            if (spawned) {
              spawned.grabbedByHand = handIndex;
              spawned.body.setGravityScale(0, true);
              state.grabbedId = spawned.id;
              this.throws += 1;
              this.syncReadyPreviewMesh();
            }
          }
        } else if (state.grabbedId !== null) {
          const grabbed = this.projectiles.find((p) => p.id === state.grabbedId);
          if (!grabbed) {
            state.grabbedId = null;
          } else if (isPinching) {
            grabbed.body.setTranslation(
              {x: state.tipPos.x, y: state.tipPos.y, z: state.tipPos.z},
              true,
            );
            grabbed.mesh.position.set(localTipX, localTipY, localTipZ);
          } else {
            // Release toss with hand velocity boost!
            grabbed.grabbedByHand = null;
            grabbed.body.setGravityScale(1, true);
            const boost = 1.65;
            grabbed.body.setLinvel(
              {
                x: clamp(state.tipVel.x * boost, -5, 5),
                y: clamp(state.tipVel.y * boost + 1.4, 0.5, 5.5),
                z: clamp(state.tipVel.z * boost - 1.1, -6.5, 3),
              },
              true,
            );
            state.grabbedId = null;
            this.throwCooldown = 0.25;
            this.audio.playLaunch(0.7);
          }
        }

        // Physical hand-bat impulse against rolling coins
        const handSpeed = state.tipVel.length();
        if (handSpeed > 0.35 && state.grabbedId === null) {
          for (const p of this.projectiles) {
            if (p.grabbedByHand !== null) continue;
            const d = p.mesh.position.distanceTo(
              _tmpVecA.set(localTipX, localTipY, localTipZ),
            );
            if (d < 0.085) {
              p.body.applyImpulse(
                {
                  x: clamp(state.tipVel.x * 0.14, -0.9, 0.9),
                  y: clamp(Math.abs(state.tipVel.y) * 0.08 + 0.06, 0, 0.5),
                  z: clamp(state.tipVel.z * 0.14, -1.1, 0.8),
                },
                true,
              );
            }
          }
        }
      }
    }

    if (anyActive !== this.handTrackingActive) {
      this.handTrackingActive = anyActive;
      this.emitHud();
    }
  }

  private applyCameraForPhase(lerpFactor: number) {
    if (this.inXRSession) return;
    const cam = xb.core.camera;
    if (!cam) return;

    const shake = this.trauma * this.trauma * 0.028;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    if (this.phase === 'title') {
      // Slow sweeping showcase camera tour highlighting table + Crown Ring
      const t = this.elapsedClock * 0.28;
      _tmpVecA.set(
        Math.sin(t) * 0.58,
        TABLE_WORLD_Y + 0.68 + Math.sin(t * 1.4) * 0.05,
        TABLE_WORLD_Z + 1.55,
      );
      _tmpVecB.set(0, TABLE_WORLD_Y + 0.18, TABLE_WORLD_Z - 0.16);
    } else {
      // Ergonomic arcade play view looking cleanly across tray toward all 3 vaults
      _tmpVecA.set(sx, TABLE_WORLD_Y + 0.72 + sy, TABLE_WORLD_Z + 1.24);
      _tmpVecB.set(0, TABLE_WORLD_Y + 0.14, TABLE_WORLD_Z - 0.24);
    }

    cam.position.lerp(_tmpVecA, lerpFactor);
    cam.lookAt(_tmpVecB);
  }

  override update() {
    const rawDt = Math.min(xb.getDeltaTime(), 0.05);
    this.elapsedClock += rawDt;
    this.trauma = Math.max(0, this.trauma - rawDt * 2.2);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.particles.update(rawDt);
      this.applyCameraForPhase(1 - Math.exp(-9 * rawDt));
      return;
    }

    // Gentle living animations (always running on title & playing)
    for (const target of this.targets) {
      target.flash = Math.max(0, target.flash - rawDt * 3.0);
      if (target.id === 'center') {
        target.ringMesh.rotation.z += rawDt * (this.feverRemaining > 0 ? 2.4 : 0.85);
        target.group.position.x =
          this.phase === 'playing'
            ? Math.sin(this.elapsedClock * 0.85) * 0.12
            : 0;
        target.group.position.y =
          target.basePos.y + Math.sin(this.elapsedClock * 1.7) * 0.025;
      } else {
        target.ringMesh.rotation.z += rawDt * 0.6;
      }
      target.glowMat.emissiveIntensity =
        (this.feverRemaining > 0 ? 1.15 : 0.65) + target.flash * 1.9;
    }

    for (const b of this.bumpers) {
      b.flash = Math.max(0, b.flash - rawDt * 3.5);
      b.capMat.emissiveIntensity = 0.35 + b.flash * 2.2;
      const pulseScale = 1 + b.flash * 0.16;
      b.group.scale.set(pulseScale, 1 + b.flash * 0.08, pulseScale);
    }

    // Showcase floating props gently rotate & hide once actively playing
    this.showcaseGroup.visible = this.phase === 'title';
    if (this.showcaseGroup.visible) {
      const gem = this.showcaseGroup.getObjectByName('ShowcaseGem');
      const star = this.showcaseGroup.getObjectByName('ShowcaseStar');
      if (gem) {
        gem.rotation.y = this.elapsedClock * 0.9;
        gem.position.y = 0.28 + Math.sin(this.elapsedClock * 1.6) * 0.035;
      }
      if (star) {
        star.rotation.y = -this.elapsedClock * 1.05;
        star.position.y = 0.28 + Math.cos(this.elapsedClock * 1.5) * 0.035;
      }
    }

    // Animate & respawn floating grabbable collectible coins during play
    const showCollectibles = this.phase === 'playing' || this.phase === 'paused';
    for (const c of this.collectibles) {
      if (!showCollectibles) {
        c.group.visible = false;
        continue;
      }
      if (c.collected) {
        c.group.visible = false;
        if (this.phase === 'playing') {
          c.respawnTimer -= rawDt;
          if (c.respawnTimer <= 0) {
            this.respawnCollectible(c);
          }
        }
        continue;
      }
      c.group.visible = true;
      c.coinBody.rotation.y += rawDt * (c.kind === 'crown' ? 2.4 : 1.7);
      c.haloMesh.rotation.z -= rawDt * 1.3;
      const pulse = 1 + Math.sin(this.elapsedClock * 4.2 + c.bobPhase) * 0.06;
      c.haloMesh.scale.setScalar(pulse);
      c.group.position.set(
        c.baseLocalPos.x,
        c.baseLocalPos.y + Math.sin(this.elapsedClock * 2.1 + c.bobPhase) * 0.032,
        c.baseLocalPos.z,
      );
    }

    // Ready tray treasure bob & spin (visible on both Title & Playing so player sees what they toss)
    if (this.readyPreviewMesh) {
      this.readyPreviewMesh.visible =
        this.phase === 'title' || (this.phase === 'playing' && this.throwCooldown < 0.1);
      this.readyPreviewMesh.rotation.y += rawDt * 1.4;
      this.readyPreviewMesh.position.y =
        LAUNCH_LOCAL_POS.y + Math.sin(this.elapsedClock * 3.2) * 0.008;
    }

    // Golden Rush lighting mood shift
    this.rimLight.intensity =
      this.feverRemaining > 0
        ? 6.2 + Math.sin(this.elapsedClock * 10) * 1.4
        : 3.2;

    if (this.phase === 'playing') {
      this.throwCooldown = Math.max(0, this.throwCooldown - rawDt);

      // Keyboard aim sweep
      const aimSpeed = 1.05;
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
        this.aimLocalX = clamp(this.aimLocalX - aimSpeed * rawDt, -0.56, 0.56);
      }
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
        this.aimLocalX = clamp(this.aimLocalX + aimSpeed * rawDt, -0.56, 0.56);
      }
      if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) {
        this.aimLocalZ = clamp(this.aimLocalZ - aimSpeed * 0.65 * rawDt, -0.48, -0.14);
      }
      if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) {
        this.aimLocalZ = clamp(this.aimLocalZ + aimSpeed * 0.65 * rawDt, -0.48, -0.14);
      }

      if (this.isCharging) {
        this.chargeRatio += this.chargeDir * rawDt * 1.1;
        if (this.chargeRatio >= 1) {
          this.chargeRatio = 1;
          this.chargeDir = -1;
        } else if (this.chargeRatio <= 0.25) {
          this.chargeRatio = 0.25;
          this.chargeDir = 1;
        }
      }

      // Countdown timers
      if (this.feverRemaining > 0) {
        this.feverRemaining = Math.max(0, this.feverRemaining - rawDt);
        if (this.feverRemaining === 0) this.syncReadyPreviewMesh();
      }
      this.timeRemaining = Math.max(0, this.timeRemaining - rawDt);
      if (this.timeRemaining <= 0) {
        this.finishRound();
      }

      this.updateTrajectoryPreview();
    } else {
      for (const d of this.arcDots) d.visible = false;
      this.aimReticle.visible = false;
    }

    this.updateHandTracking(rawDt);
    this.particles.update(rawDt);
    this.updateSpatialScoreCard();
    this.applyCameraForPhase(1 - Math.exp(-7 * rawDt));

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateTrajectoryPreview() {
    const {origin, target, vel, flightTime} = this.getCurrentAimVelocity();
    const pts = sampleArcPoints(origin, vel, GRAVITY_Y, ARC_DOT_COUNT, flightTime);
    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      const p = pts[i];
      const dot = this.arcDots[i];
      dot.position.set(p.x, p.y, p.z);
      dot.visible = true;
    }
    this.aimReticle.position.set(target.x, Math.max(0.015, target.y - 0.05), target.z);
    const pulse = 1 + Math.sin(this.elapsedClock * 6) * 0.08;
    this.aimReticle.scale.setScalar(pulse);
    this.aimReticle.visible = true;
  }

  private updateSpatialScoreCard() {
    if (!this.spatialScoreCard || !this.spatialCashText || !this.spatialInfoText || !this.spatialTimeBar) {
      return;
    }
    this.spatialScoreCard.visible = this.inXRSession && this.phase === 'playing';
    if (!this.spatialScoreCard.visible) return;
    this.spatialCashText.text = formatMoney(this.runEarned);
    const combo = getComboMultiplier(this.streak);
    this.spatialInfoText.text =
      this.feverRemaining > 0
        ? `RUSH 2× · Streak ${this.streak}`
        : `Streak ${this.streak} · ×${combo.toFixed(combo % 1 === 0 ? 1 : 2)}`;
    this.spatialTimeBar.value = this.timeRemaining;
  }

  private finishRound() {
    this.phase = 'gameover';
    document.body.dataset.state = 'gameover';
    this.isCharging = false;
    this.runSnapshot = createRunSnapshot({
      earned: this.runEarned,
      totalBank: this.save.totalBank,
      previousBestRun: this.save.bestRun,
      hits: this.hits,
      throws: this.throws,
      coinsGrabbedInRun: this.coinsGrabbedInRun,
      maxStreak: this.maxStreak,
      previousBestStreak: this.save.bestStreak,
      bumperHits: this.bumperHitsTotal,
      jackpots: this.jackpotsTotal,
    });
    this.save.bestRun = this.runSnapshot.bestRun;
    this.save.bestStreak = this.runSnapshot.bestStreak;
    this.persistSave();
    this.syncToCloud('round_end', this.runEarned, 'Round Complete');
    this.audio.playRoundEnd();
    this.emitHud();
  }

  private emitHud() {
    this.onHudChange({
      phase: this.phase,
      runEarned: Math.round(this.runEarned),
      totalBank: Math.round(this.save.totalBank),
      bestRun: Math.round(this.save.bestRun),
      coinsGrabbed: this.save.coinsGrabbed,
      timeRemaining: Math.ceil(this.timeRemaining),
      roundDuration: ROUND_DURATION_SECONDS,
      streak: this.streak,
      maxStreak: this.maxStreak,
      comboMultiplier: getComboMultiplier(this.streak),
      feverRemaining: this.feverRemaining,
      tierLevel: this.save.tierLevel,
      magnetLevel: this.save.magnetLevel,
      nextTierCost: getNextTierCost(this.save.tierLevel),
      nextMagnetCost: getNextMagnetCost(this.save.magnetLevel),
      feverCost: FEVER_COST,
      activeKind: this.getCurrentSpawnKind(),
      powerCharge: this.chargeRatio,
      muted: this.save.muted,
      vrMode: this.vrMode,
      handTrackingActive: this.handTrackingActive,
      playerName: this.playerName,
      isSignedIn: this.isSignedIn,
      authBusy: this.authBusy,
      authError: this.authError,
      leaderboardOpen: this.leaderboardOpen,
      leaderboard: this.leaderboard,
      leaderboardLoading: this.leaderboardLoading,
      lastRewardText: this.lastRewardText,
      lastRewardSeq: this.lastRewardSeq,
      runSnapshot: this.runSnapshot,
    });
  }

  override dispose() {
    this.authUnsubscribe?.();
    this.authUnsubscribe = null;
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('blur', this.boundWindowBlur);
    document.removeEventListener('visibilitychange', this.boundVisibility);

    this.clearProjectiles();
    this.disposeCollectibles();
    if (this.physicsMgr) {
      for (const b of this.staticBodies) {
        this.physicsMgr.blendedWorld.removeRigidBody(b);
      }
      this.staticBodies = [];
    }
    this.readyPreviewDisposables.forEach((d) => d.dispose());
    this.ownedDisposables.forEach((d) => d.dispose());
    this.particles.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.envRT?.dispose();
    this.pmremGenerator?.dispose();
  }
}
