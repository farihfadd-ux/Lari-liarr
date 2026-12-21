import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { StreetAudio } from './audio';
import {
  buildDistanceMarkerStrip,
  buildFinishGate,
  buildRelayHandoverZone,
  buildRoadsideTree,
  buildRukoBuilding,
  buildRunnerModel,
  buildStreetlightPole,
  buildUtilityPole,
  buildWarungTenda,
  setRunnerJerseyColors,
  type RunnerRig,
} from './models';
import { buildGymRoom, type GymRoomBundle, type GymStationId } from './gymRoom';
import { buildHubRoom, type HubRoomBundle } from './hubRoom';
import { buildShopRoom, type ShopRoomBundle } from './shopRoom';
import { createStreetTextures, type StreetTexturePack } from './textures';
import {
  getAuraDef,
  type AuraId,
  type SkillLevels,
} from './progression';
import {
  BURST_SPEED,
  CRUISE_SPEED,
  CURB_WIDTH,
  FATIGUE_SPEED,
  LANE_X,
  RACE_DISTANCE,
  RELAY_HANDOVER_POINTS,
  RELAY_SWEET_EARLY,
  RELAY_SWEET_LATE,
  RELAY_ZONE_EARLY,
  RELAY_ZONE_LATE,
  ROAD_WIDTH,
  SIDEWALK_WIDTH,
  SPRINT_SPEED,
  WORLD_LOOP_LENGTH,
  loadMuted,
  saveMuted,
  type CountdownLabel,
  type GamePhase,
  type HandoverHudState,
  type HandoverPhase,
  type HandoverRating,
  type HudSnapshot,
  type RaceFinishResult,
  type RaceMode,
  type RunnerProgress,
} from './types';

interface SideSegment {
  group: THREE.Group;
  z: number;
}

interface DistanceMarkerItem {
  mesh: THREE.Mesh;
  distanceMark: number;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface TrailParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vzExtra: number;
  life: number;
  maxLife: number;
  baseScaleX: number;
  baseScaleY: number;
  baseScaleZ: number;
  spin: number;
}

const TRAIL_POOL_SIZE = 44;

interface RelayLegRunner {
  name: string;
  jacket: number;
  stripe: number;
  cssColor: string;
}

const PLAYER_TEAM_ROSTER: readonly [RelayLegRunner, RelayLegRunner, RelayLegRunner] = [
  { name: 'Kamu', jacket: 0xe04236, stripe: 0xfff3db, cssColor: '#e04236' },
  { name: 'Dito', jacket: 0xea580c, stripe: 0xfef3c7, cssColor: '#ea580c' },
  { name: 'Nadia', jacket: 0xbe123c, stripe: 0xfde047, cssColor: '#be123c' },
];

const RIVAL_TEAM_ROSTERS: Record<
  'bima' | 'sari',
  readonly [RelayLegRunner, RelayLegRunner, RelayLegRunner]
> = {
  bima: [
    { name: 'Bima', jacket: 0x138f84, stripe: 0xf8d45c, cssColor: '#0d9488' },
    { name: 'Raka', jacket: 0x0e7490, stripe: 0xe0f2fe, cssColor: '#0891b2' },
    { name: 'Tika', jacket: 0x047857, stripe: 0xfde047, cssColor: '#059669' },
  ],
  sari: [
    { name: 'Sari', jacket: 0xe58a1c, stripe: 0xfff8e6, cssColor: '#d97706' },
    { name: 'Gilang', jacket: 0xc2410c, stripe: 0xfef3c7, cssColor: '#c2410c' },
    { name: 'Lina', jacket: 0xa16207, stripe: 0xfef08a, cssColor: '#ca8a04' },
  ],
};

interface RivalState {
  id: 'bima' | 'sari';
  name: string;
  color: string;
  rig: RunnerRig;
  lane: 0 | 2;
  distance: number;
  speed: number;
  stamina: number;
  sprinting: boolean;
  fatigued: boolean;
  stridePhase: number;
  finishTime: number | null;
  targetCruise: number;
  targetSprint: number;
  sprintThreshold: number;
  recoverThreshold: number;
  surgeBias: number;
  leg: 1 | 2 | 3;
  handoverIndex: number;
  handoverBoostTimer: number;
}

interface WaitingTeammateItem {
  rig: RunnerRig;
  handoverMark: number;
  lane: 0 | 1 | 2;
  teamId: 'player' | 'bima' | 'sari';
  done: boolean;
}

interface RelayZoneItem {
  group: THREE.Group;
  handoverMark: number;
}

const SEGMENT_SPACING = 20;
const SEGMENT_COUNT = Math.floor(WORLD_LOOP_LENGTH / SEGMENT_SPACING);
const DISTANCE_MARKS = [50, 100, 150, 200, 250];

function detectSoftwareGl(): boolean {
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

function createCableGeometry(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  sag: number
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(
      new THREE.Vector3(
        THREE.MathUtils.lerp(x1, x2, t),
        THREE.MathUtils.lerp(y1, y2, t) - Math.sin(t * Math.PI) * sag,
        THREE.MathUtils.lerp(z1, z2, t)
      )
    );
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.Sprite
    ) {
      if (obj.geometry) {
        geometries.add(obj.geometry);
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m) materials.add(m);
        }
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  root.clear();
}

function createRadialCanvasTexture(
  stops: Array<[number, string]>
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2
    );
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class LariLiarEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onRaceFinish: (result: Omit<RaceFinishResult, 'baseCoins' | 'bonusCoins' | 'totalCoins' | 'isNewBest'>) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raceTextures: StreetTexturePack | null = null;
  private playerShadowTex: THREE.CanvasTexture;
  private auraGlowTex: THREE.CanvasTexture;
  private audio: StreetAudio;
  private isSoftwareGl: boolean;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private contextLost = false;
  private hudEmitTimer = 0;

  // Lazy-mounted active 3D scene (only ONE room/track resides in GPU memory at a time)
  private raceWorldGroup: THREE.Group | null = null;
  private hubRoom: HubRoomBundle | null = null;
  private gymRoom: GymRoomBundle | null = null;
  private shopRoom: ShopRoomBundle | null = null;
  private startLineGroup: THREE.Group | null = null;
  private finishGate: THREE.Group | null = null;
  private distanceMarkers: DistanceMarkerItem[] = [];
  private relayZones: RelayZoneItem[] = [];
  private waitingTeammates: WaitingTeammateItem[] = [];
  private sideSegments: SideSegment[] = [];
  private particles: ParticleItem[] = [];
  private particleGeo: THREE.BoxGeometry;
  private particleMats: THREE.MeshBasicMaterial[] = [];

  // Strictly capped object pool for Aura sprint/burst trails
  private trailPool: TrailParticle[] = [];
  private trailGeo: THREE.BoxGeometry;
  private trailPrimaryMat: THREE.MeshBasicMaterial;
  private trailSecondaryMat: THREE.MeshBasicMaterial;
  private trailEmitAccum = 0;

  // Actors (fixed straight lanes: Bima=0, Player=1, Sari=2)
  private playerRig: RunnerRig;
  private auraGroup: THREE.Group;
  private auraGlowPool: THREE.Mesh;
  private auraRingOuter: THREE.Mesh;
  private auraRingInner: THREE.Mesh;
  private auraHaloRing: THREE.Mesh;
  private auraBands: THREE.Mesh[] = [];
  private activeAura: AuraId = 'none';
  private auraReady = false;
  private auraPreviewTimer = 0;
  private hubDrawerOpen = false;
  private hubCamShiftX = 0;
  private hubSceneMode: 'home' | 'gym' | 'shop' = 'home';
  private selectedGymStation: GymStationId | null = null;
  private hoveredGymStation: GymStationId | null = null;
  private previewAura: AuraId | null = null;
  private hoveredShopAura: AuraId | null = null;
  private shopMarkerTimer = 0;
  private gymPointerDownX = 0;
  private gymPointerDownY = 0;
  private gymMarkerTimer = 0;
  private onGymStationSelect: ((station: GymStationId) => void) | null = null;
  private onGymMarkersUpdate:
    | ((
        positions: Record<GymStationId, { x: number; y: number; visible: boolean }>
      ) => void)
    | null = null;
  private onShopAuraSelect: ((auraId: AuraId) => void) | null = null;
  private onShopMarkersUpdate:
    | ((positions: Record<AuraId, { x: number; y: number; visible: boolean }>) => void)
    | null = null;
  private skills: SkillLevels = { speed: 1, stamina: 1, acceleration: 1 };
  private pumpPulseTimer = 0;
  private menuSpaceBlocked = false;
  private rivals: RivalState[] = [];

  // Game state
  private phase: GamePhase = 'menu';
  private raceMode: RaceMode = 'sprint';
  private countdownTimer = 0;
  private lastCountdownLabel: CountdownLabel = null;
  private countdownGoTimer = 0;

  private playerDistance = 0;
  private playerSpeed = 0;
  private playerStamina = 100;
  private playerHoldingSprint = false;
  private playerBurstTimer = 0;
  private playerFatigueTimer = 0;
  private playerStride = 0;
  private playerFootstepToggle = false;
  private playerFinishTime: number | null = null;
  private playerRank: 1 | 2 | 3 = 1;

  // Relay (Estafet 300m) state
  private playerLeg: 1 | 2 | 3 = 1;
  private handoverIndex = 0;
  private handoverPhase: HandoverPhase = 'inactive';
  private handoverRating: HandoverRating = null;
  private handoverStaminaGain = 0;
  private handoverFeedbackTimer = 0;
  private handoverBoostTimer = 0;
  private perfectHandovers = 0;

  private topSpeedKmh = 0;
  private elapsedTime = 0;
  private menuOrbitTime = 0;

  // Reusable scratch vectors & raycaster
  private readonly _camTarget = new THREE.Vector3();
  private readonly _lookTarget = new THREE.Vector3();
  private readonly _runnerTarget = new THREE.Vector3();
  private readonly _pointerNdc = new THREE.Vector2();
  private readonly _projVec = new THREE.Vector3();
  private readonly _raycaster = new THREE.Raycaster();

  // Bound listeners
  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onRaceFinish: (result: Omit<RaceFinishResult, 'baseCoins' | 'bonusCoins' | 'totalCoins' | 'isNewBest'>) => void,
    initialSkills: SkillLevels,
    initialAura: AuraId
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onRaceFinish = onRaceFinish;
    this.skills = { ...initialSkills };
    this.activeAura = initialAura;
    this.audio = new StreetAudio(loadMuted());
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x3a324f);
    this.scene.fog = new THREE.FogExp2(0x463a52, 0.008);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 340);
    this.updateCameraFovForAspect(width / height);
    this.camera.position.set(0, 4.4, 8.2);
    this.camera.lookAt(0, 1.5, -14);

    // Tiny persistent textures kept for the shared player rig & aura glow across all 4 scenes
    this.playerShadowTex = createRadialCanvasTexture([
      [0, 'rgba(10, 12, 22, 0.72)'],
      [0.55, 'rgba(10, 12, 22, 0.34)'],
      [1, 'rgba(10, 12, 22, 0)'],
    ]);
    this.auraGlowTex = createRadialCanvasTexture([
      [0, 'rgba(255, 255, 255, 0.95)'],
      [0.45, 'rgba(255, 255, 255, 0.48)'],
      [1, 'rgba(255, 255, 255, 0)'],
    ]);

    const hemi = new THREE.HemisphereLight(0x8899d6, 0x4f3a30, 1.28);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffcb80, 1.55);
    keyLight.position.set(16, 26, 12);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffaa5c, 0.65);
    rimLight.position.set(-10, 12, -28);
    this.scene.add(rimLight);

    this.particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.initParticlePool();

    // Player runner locked in center lane (Lane 1) and reused across all 4 3D scenes
    this.playerRig = buildRunnerModel(
      {
        jacket: 0xe04236,
        stripe: 0xfff3db,
        pants: 0x22283a,
        shoe: 0xf4efe3,
        skin: 0xd0966e,
        hair: 0x1c1816,
        cap: 0x1e2538,
        pack: 0x2d3a54,
      },
      { contactShadow: this.playerShadowTex }
    );
    this.scene.add(this.playerRig.root);

    // Strictly capped object-pooled Aura trail (44 meshes max for smooth Android FPS)
    this.trailGeo = new THREE.BoxGeometry(0.14, 0.14, 0.62);
    this.trailPrimaryMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trailSecondaryMat = new THREE.MeshBasicMaterial({
      color: 0xcffafe,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.initTrailPool();

    // Stylized 3D Aura rig attached to the player runner (visible on Home Hub & in race)
    this.auraGroup = new THREE.Group();

    const glowMat = new THREE.MeshBasicMaterial({
      map: this.auraGlowTex,
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraGlowPool = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), glowMat);
    this.auraGlowPool.rotation.x = -Math.PI / 2;
    this.auraGlowPool.position.y = 0.035;
    this.auraGroup.add(this.auraGlowPool);

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.9, 28),
      outerMat
    );
    this.auraRingOuter.rotation.x = -Math.PI / 2;
    this.auraRingOuter.position.y = 0.05;
    this.auraGroup.add(this.auraRingOuter);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xcffafe,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraRingInner = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.6, 24),
      innerMat
    );
    this.auraRingInner.rotation.x = -Math.PI / 2;
    this.auraRingInner.position.y = 0.065;
    this.auraGroup.add(this.auraRingInner);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraHaloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.032, 8, 28),
      haloMat
    );
    this.auraHaloRing.rotation.x = Math.PI / 2;
    this.auraHaloRing.position.y = 0.98;
    this.auraGroup.add(this.auraHaloRing);

    for (let i = 0; i < 6; i++) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.36, 0.09),
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const angle = (i / 6) * Math.PI * 2;
      band.position.set(
        Math.cos(angle) * 0.78,
        0.52 + (i % 3) * 0.28,
        Math.sin(angle) * 0.78
      );
      this.auraGroup.add(band);
      this.auraBands.push(band);
    }
    this.playerRig.root.add(this.auraGroup);
    this.applyLoadout(this.skills, this.activeAura);
    this.auraReady = true;

    // Mount only the initial Home Hub room (Gym, Shop, and Race Track are lazy-loaded & disposed on exit)
    this.syncSceneMode();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.boundResize = this.handleResize.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = () => this.setSprintHold(false);
    this.boundContextLost = this.handleContextLost.bind(this);
    this.boundContextRestored = this.handleContextRestored.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.boundContextLost);
    canvas.addEventListener('webglcontextrestored', this.boundContextRestored);
    canvas.addEventListener('pointerdown', this.boundPointerDown);
    canvas.addEventListener('pointermove', this.boundPointerMove);
    canvas.addEventListener('pointerup', this.boundPointerUp);

    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private ensureHubRoom(): HubRoomBundle {
    if (!this.hubRoom) {
      this.hubRoom = buildHubRoom();
      this.scene.add(this.hubRoom.group);
    }
    return this.hubRoom;
  }

  private disposeHubRoom(): void {
    if (!this.hubRoom) return;
    this.scene.remove(this.hubRoom.group);
    this.hubRoom.dispose();
    disposeObjectTree(this.hubRoom.group);
    this.hubRoom = null;
  }

  private ensureGymRoom(): GymRoomBundle {
    if (!this.gymRoom) {
      this.gymRoom = buildGymRoom();
      this.scene.add(this.gymRoom.group);
    }
    return this.gymRoom;
  }

  private disposeGymRoom(): void {
    if (!this.gymRoom) return;
    this.scene.remove(this.gymRoom.group);
    this.gymRoom.dispose();
    disposeObjectTree(this.gymRoom.group);
    this.gymRoom = null;
  }

  private ensureShopRoom(): ShopRoomBundle {
    if (!this.shopRoom) {
      this.shopRoom = buildShopRoom();
      this.scene.add(this.shopRoom.group);
    }
    return this.shopRoom;
  }

  private disposeShopRoom(): void {
    if (!this.shopRoom) return;
    this.scene.remove(this.shopRoom.group);
    this.shopRoom.dispose();
    disposeObjectTree(this.shopRoom.group);
    this.shopRoom = null;
  }

  private ensureRaceWorld(): THREE.Group {
    if (this.raceWorldGroup && this.raceTextures) {
      return this.raceWorldGroup;
    }
    const textures = createStreetTextures(
      this.renderer.capabilities.getMaxAnisotropy()
    );
    const group = new THREE.Group();

    this.buildSkyDome(group, textures);
    this.buildRoadCorridor(group, textures);

    const startLine = this.buildStartLineBanner();
    group.add(startLine);

    const finishGate = buildFinishGate(textures);
    group.add(finishGate);

    const distanceMarkers = DISTANCE_MARKS.map((mark, idx) => {
      const mesh = buildDistanceMarkerStrip(textures.distanceMarkers[idx]);
      group.add(mesh);
      return { mesh, distanceMark: mark };
    });

    const sideSegments = this.buildSideSegments(group, textures);

    // Relay 3D handover zones (100m & 200m) and waiting teammates
    const relayZones: RelayZoneItem[] = [];
    const waitingTeammates: WaitingTeammateItem[] = [];
    if (this.raceMode === 'relay') {
      RELAY_HANDOVER_POINTS.forEach((mark, idx) => {
        const zoneGroup = buildRelayHandoverZone(
          RELAY_ZONE_EARLY,
          RELAY_ZONE_LATE,
          RELAY_SWEET_EARLY,
          RELAY_SWEET_LATE
        );
        zoneGroup.position.z = -mark;
        group.add(zoneGroup);
        relayZones.push({ group: zoneGroup, handoverMark: mark });

        const legIdx = idx + 1; // 1 for 100m (Leg 2), 2 for 200m (Leg 3)
        const pDef = PLAYER_TEAM_ROSTER[legIdx];
        const pMate = buildRunnerModel(
          {
            jacket: pDef.jacket,
            stripe: pDef.stripe,
            pants: 0x22283a,
            shoe: 0xf4efe3,
            skin: 0xd0966e,
            hair: 0x1c1816,
            headband: 0xfbbf24,
          },
          textures
        );
        pMate.root.position.set(LANE_X[1] + 0.62, 0, -mark);
        group.add(pMate.root);
        waitingTeammates.push({
          rig: pMate,
          handoverMark: mark,
          lane: 1,
          teamId: 'player',
          done: false,
        });

        const bDef = RIVAL_TEAM_ROSTERS.bima[legIdx];
        const bMate = buildRunnerModel(
          {
            jacket: bDef.jacket,
            stripe: bDef.stripe,
            pants: 0x24303c,
            shoe: 0xf3f5f8,
            skin: 0xc28862,
            hair: 0x1a1715,
            headband: 0xf59e0b,
          },
          textures
        );
        bMate.root.position.set(LANE_X[0] - 0.52, 0, -mark);
        group.add(bMate.root);
        waitingTeammates.push({
          rig: bMate,
          handoverMark: mark,
          lane: 0,
          teamId: 'bima',
          done: false,
        });

        const sDef = RIVAL_TEAM_ROSTERS.sari[legIdx];
        const sMate = buildRunnerModel(
          {
            jacket: sDef.jacket,
            stripe: sDef.stripe,
            pants: 0x1f2a44,
            shoe: 0xe2f5ee,
            skin: 0xd9a079,
            hair: 0x211917,
            headband: 0xdc4437,
          },
          textures
        );
        sMate.root.position.set(LANE_X[2] + 0.52, 0, -mark);
        group.add(sMate.root);
        waitingTeammates.push({
          rig: sMate,
          handoverMark: mark,
          lane: 2,
          teamId: 'sari',
          done: false,
        });
      });
    }

    // 2 AI rivals locked strictly in their own straight lanes (Left=0, Right=2)
    const rivals: RivalState[] = [
      {
        id: 'bima',
        name: 'Bima',
        color: '#0d9488',
        rig: buildRunnerModel(
          {
            jacket: RIVAL_TEAM_ROSTERS.bima[0].jacket,
            stripe: RIVAL_TEAM_ROSTERS.bima[0].stripe,
            pants: 0x24303c,
            shoe: 0xf3f5f8,
            skin: 0xc28862,
            hair: 0x1a1715,
            headband: 0xf59e0b,
          },
          textures
        ),
        lane: 0,
        distance: 0,
        speed: 0,
        stamina: 100,
        sprinting: false,
        fatigued: false,
        stridePhase: 0.7,
        finishTime: null,
        targetCruise: 13.8,
        targetSprint: 21.3,
        sprintThreshold: 56,
        recoverThreshold: 22,
        surgeBias: 0,
        leg: 1,
        handoverIndex: 0,
        handoverBoostTimer: 0,
      },
      {
        id: 'sari',
        name: 'Sari',
        color: '#d97706',
        rig: buildRunnerModel(
          {
            jacket: RIVAL_TEAM_ROSTERS.sari[0].jacket,
            stripe: RIVAL_TEAM_ROSTERS.sari[0].stripe,
            pants: 0x1f2a44,
            shoe: 0xe2f5ee,
            skin: 0xd9a079,
            hair: 0x211917,
            headband: 0xdc4437,
          },
          textures
        ),
        lane: 2,
        distance: 0,
        speed: 0,
        stamina: 100,
        sprinting: false,
        fatigued: false,
        stridePhase: 2.1,
        finishTime: null,
        targetCruise: 13.6,
        targetSprint: 21.6,
        sprintThreshold: 64,
        recoverThreshold: 18,
        surgeBias: 0,
        leg: 1,
        handoverIndex: 0,
        handoverBoostTimer: 0,
      },
    ];
    for (const r of rivals) {
      r.rig.baton.visible = this.raceMode === 'relay';
      group.add(r.rig.root);
    }

    this.scene.add(group);
    this.raceTextures = textures;
    this.raceWorldGroup = group;
    this.startLineGroup = startLine;
    this.finishGate = finishGate;
    this.distanceMarkers = distanceMarkers;
    this.relayZones = relayZones;
    this.waitingTeammates = waitingTeammates;
    this.sideSegments = sideSegments;
    this.rivals = rivals;
    return group;
  }

  private disposeRaceWorld(): void {
    if (this.raceWorldGroup) {
      this.scene.remove(this.raceWorldGroup);
      disposeObjectTree(this.raceWorldGroup);
      this.raceWorldGroup = null;
    }
    if (this.raceTextures) {
      this.raceTextures.dispose();
      this.raceTextures = null;
    }
    this.startLineGroup = null;
    this.finishGate = null;
    this.distanceMarkers = [];
    this.relayZones = [];
    this.waitingTeammates = [];
    this.sideSegments = [];
    this.rivals = [];
  }

  private clearParticles(): void {
    for (const p of this.particles) {
      p.life = 0;
      p.mesh.visible = false;
    }
  }

  private buildSkyDome(group: THREE.Group, textures: StreetTexturePack): void {
    const skyGeo = new THREE.SphereGeometry(270, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: textures.sky,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.position.set(0, 12, -20);
    group.add(skyDome);

    const cityMat = new THREE.MeshBasicMaterial({
      color: 0x26233d,
      fog: true,
    });
    for (let i = 0; i < 20; i++) {
      const h = 14 + ((i * 19) % 28);
      const w = 8 + ((i * 11) % 14);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8), cityMat);
      const angle = Math.PI * 0.14 + (i / 19) * Math.PI * 0.72;
      const dist = 205;
      b.position.set(
        Math.cos(angle) * dist * 1.15,
        h / 2 - 2,
        -Math.sin(angle) * dist
      );
      group.add(b);
    }
  }

  private buildRoadCorridor(group: THREE.Group, textures: StreetTexturePack): void {
    const totalLen = 280;
    const centerZ = -110;

    const earthMat = new THREE.MeshStandardMaterial({
      color: 0x252432,
      roughness: 0.96,
    });
    const earth = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), earthMat);
    earth.rotation.x = -Math.PI / 2;
    earth.position.set(0, -0.08, centerZ);
    group.add(earth);

    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.86,
      metalness: 0.04,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, totalLen), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, centerZ);
    group.add(road);

    const curbMat = new THREE.MeshStandardMaterial({
      map: textures.kanstin,
      roughness: 0.78,
      metalness: 0.02,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      roughness: 0.9,
      metalness: 0.02,
    });

    for (const side of [-1, 1] as const) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(CURB_WIDTH, 0.2, totalLen),
        curbMat
      );
      curb.position.set(side * (ROAD_WIDTH / 2 + CURB_WIDTH / 2), 0.1, centerZ);
      group.add(curb);

      const walk = new THREE.Mesh(
        new THREE.BoxGeometry(SIDEWALK_WIDTH, 0.16, totalLen),
        sidewalkMat
      );
      walk.position.set(
        side * (ROAD_WIDTH / 2 + CURB_WIDTH + SIDEWALK_WIDTH / 2),
        0.08,
        centerZ
      );
      group.add(walk);
    }
  }

  private buildStartLineBanner(): THREE.Group {
    const group = new THREE.Group();
    const whiteMat = new THREE.MeshBasicMaterial({
      color: 0xf4efe3,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const darkMat = new THREE.MeshBasicMaterial({
      color: 0x202330,
      transparent: true,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const cols = 12;
    const cellW = (ROAD_WIDTH - 0.8) / cols;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < cols; c++) {
        const sq = new THREE.Mesh(
          new THREE.PlaneGeometry(cellW, 0.62),
          (r + c) % 2 === 0 ? whiteMat : darkMat
        );
        sq.rotation.x = -Math.PI / 2;
        sq.position.set(
          -(ROAD_WIDTH - 0.8) / 2 + cellW * (c + 0.5),
          0.022,
          -0.9 - r * 0.62
        );
        group.add(sq);
      }
    }
    return group;
  }

  private buildSideSegments(
    group: THREE.Group,
    textures: StreetTexturePack
  ): SideSegment[] {
    const segments: SideSegment[] = [];
    const cableMat = new THREE.LineBasicMaterial({
      color: 0x181b28,
      transparent: true,
      opacity: 0.85,
    });

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const segGroup = new THREE.Group();
      const z = 14 - i * SEGMENT_SPACING;
      segGroup.position.z = z;

      for (const side of [-1, 1] as const) {
        const seed = i * 3 + (side === 1 ? 1 : 0);

        if ((side === -1 ? i % 2 === 0 : i % 2 === 1)) {
          const lamp = buildStreetlightPole(side, textures);
          lamp.position.set(side * (ROAD_WIDTH / 2 + CURB_WIDTH + 0.45), 0.16, 0);
          segGroup.add(lamp);
        }

        const poleX = side * (ROAD_WIDTH / 2 + CURB_WIDTH + 0.92);
        if (i % 2 === 0) {
          const uPole = buildUtilityPole();
          uPole.position.set(poleX, 0.16, -6);
          segGroup.add(uPole);

          for (const wireOffset of [-0.68, 0, 0.68]) {
            const cableGeo = createCableGeometry(
              poleX + wireOffset,
              7.22,
              -6,
              poleX + wireOffset,
              7.22,
              -6 - SEGMENT_SPACING * 2,
              1.15 + Math.abs(wireOffset) * 0.35
            );
            segGroup.add(new THREE.Line(cableGeo, cableMat));
          }
        }

        const curbOuter = side * (ROAD_WIDTH / 2 + CURB_WIDTH + SIDEWALK_WIDTH);

        if (i % 3 === 1 && (side === -1 || i % 2 === 1)) {
          const warung = buildWarungTenda(side, seed, textures);
          warung.position.set(side * (ROAD_WIDTH / 2 + CURB_WIDTH + 2.15), 0.16, 2);
          segGroup.add(warung);
        } else {
          const tree = buildRoadsideTree(seed);
          tree.position.set(side * (ROAD_WIDTH / 2 + CURB_WIDTH + 2.1), 0.16, 5.5);
          segGroup.add(tree);
        }

        for (const rz of [-5, 2.5, 10]) {
          const ruko = buildRukoBuilding(
            side,
            seed + Math.abs(Math.floor(rz)),
            textures
          );
          ruko.position.set(curbOuter + side * 3.85, 0, rz);
          segGroup.add(ruko);
        }
      }

      group.add(segGroup);
      segments.push({ group: segGroup, z });
    }
    return segments;
  }

  private initParticlePool(): void {
    const colors = [0xffcb78, 0xe8dfd0, 0xf59e0b, 0x10b981];
    this.particleMats = colors.map(
      (c) =>
        new THREE.MeshBasicMaterial({
          color: c,
          transparent: true,
          opacity: 0.9,
        })
    );
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.particleMats[0]);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        scale: 1,
      });
    }
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorIndex: number,
    spread = 2.6,
    upward = 3.2
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      p.mesh.material = this.particleMats[colorIndex % this.particleMats.length];
      p.vx = (Math.random() - 0.5) * spread * 2;
      p.vy = upward * (0.45 + Math.random() * 0.75);
      p.vz = (Math.random() - 0.3) * spread + 1.5;
      p.life = 0.28 + Math.random() * 0.24;
      p.maxLife = p.life;
      p.scale = 0.65 + Math.random() * 0.65;
      p.mesh.scale.setScalar(p.scale);
      spawned++;
      if (spawned >= count) break;
    }
  }

  private initTrailPool(): void {
    for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
      const mat = i % 2 === 0 ? this.trailPrimaryMat : this.trailSecondaryMat;
      const mesh = new THREE.Mesh(this.trailGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trailPool.push({
        mesh,
        vx: 0,
        vy: 0,
        vzExtra: 0,
        life: 0,
        maxLife: 0.4,
        baseScaleX: 1,
        baseScaleY: 1,
        baseScaleZ: 1,
        spin: 0,
      });
    }
  }

  private clearTrailPool(): void {
    this.trailEmitAccum = 0;
    for (const t of this.trailPool) {
      t.life = 0;
      t.mesh.visible = false;
    }
  }

  private emitAuraTrail(
    count: number,
    thickness: number, // 0.65 = light jog/menu, 1.0 = sprint, 1.75 = Sprint Burst
    burstSpread = 0.58
  ): void {
    const shownAura = this.getDisplayedAura();
    if (shownAura === 'none') return;
    let spawned = 0;
    const isVoid = shownAura === 'shadow_void';
    const isSolar = shownAura === 'solar_flare';
    const isJade = shownAura === 'jade_pulse';
    const isCyan = shownAura === 'neon_cyan';
    const isDawn = shownAura === 'fajar_emas';

    const inHub = this.phase === 'menu';
    const originX = inHub ? this.playerRig.root.position.x : LANE_X[1];
    const originY = inHub ? this.playerRig.root.position.y : 0;
    const originZ = inHub ? this.playerRig.root.position.z : 0.25 + Math.random() * 0.32;

    for (const t of this.trailPool) {
      if (t.life > 0) continue;
      const side = spawned % 2 === 0 ? -1 : 1;
      const laneJitter = (Math.random() - 0.5) * burstSpread * 1.4;
      const spawnX =
        originX +
        (inHub
          ? (Math.random() - 0.5) * 1.25
          : thickness >= 1.45
            ? side * (0.28 + Math.random() * 0.24)
            : laneJitter);
      const spawnY =
        originY +
        (isSolar || isDawn
          ? 0.22 + Math.random() * 0.85
          : isVoid
            ? 0.35 + Math.random() * 1.05
            : isCyan
              ? 0.28 + Math.random() * 0.92
              : 0.2 + Math.random() * 0.95);

      t.mesh.visible = true;
      t.mesh.position.set(
        spawnX,
        spawnY,
        originZ + (inHub ? (Math.random() - 0.5) * 0.85 : 0)
      );
      t.mesh.rotation.set(0, 0, isVoid ? Math.random() * Math.PI : 0);
      t.mesh.material =
        Math.random() < 0.62 ? this.trailPrimaryMat : this.trailSecondaryMat;

      t.vx = (Math.random() - 0.5) * (isJade ? 1.55 : isVoid ? 0.9 : 0.7) * (inHub ? 0.55 : thickness);
      t.vy = inHub
        ? 0.85 + Math.random() * 0.95
        : isSolar
          ? (0.9 + Math.random() * 1.45) * thickness
          : isVoid
            ? (Math.random() - 0.35) * 0.85
            : (Math.random() - 0.2) * 0.55;
      t.vzExtra = inHub
        ? (Math.random() - 0.6) * 0.55
        : (isCyan ? 4.2 : isSolar ? 2.4 : 1.6) * thickness + Math.random() * 2.0;

      const lifeBase = inHub ? 0.65 : isVoid ? 0.5 : isJade ? 0.48 : 0.38;
      t.maxLife = lifeBase + Math.random() * 0.16;
      t.life = t.maxLife;

      t.baseScaleX = (inHub ? 0.72 : isJade ? 1.25 : isVoid ? 1.35 : 0.85) * thickness;
      t.baseScaleY = (inHub ? 0.72 : isSolar ? 1.15 : isVoid ? 1.25 : 0.75) * thickness;
      t.baseScaleZ = (inHub ? 0.42 : isCyan ? 1.85 : isSolar ? 1.3 : 1.05) * thickness;
      t.spin = isVoid ? 4.5 : isSolar ? 2.4 : 0;

      t.mesh.scale.set(t.baseScaleX, t.baseScaleY, t.baseScaleZ);
      spawned++;
      if (spawned >= count) break;
    }
  }

  private updateTrailParticles(dt: number, scrollSpeed: number): void {
    const laneScroll = Math.max(0, scrollSpeed);
    for (const t of this.trailPool) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.mesh.visible = false;
        continue;
      }
      t.mesh.position.x += t.vx * dt;
      t.mesh.position.y = Math.max(0.06, t.mesh.position.y + t.vy * dt);
      t.mesh.position.z += (laneScroll + t.vzExtra) * dt;
      if (t.spin > 0) {
        t.mesh.rotation.x += t.spin * dt;
        t.mesh.rotation.z += t.spin * 0.7 * dt;
      }
      const ratio = t.life / t.maxLife;
      const crossFade = 0.25 + ratio * 0.75;
      t.mesh.scale.set(
        t.baseScaleX * crossFade,
        t.baseScaleY * crossFade,
        t.baseScaleZ * (0.45 + ratio * 0.9)
      );
    }
  }

  private updateCameraFovForAspect(aspect: number): void {
    this.camera.fov = aspect < 0.75 ? 68 : aspect < 1.1 ? 64 : 58;
    this.camera.updateProjectionMatrix();
  }

  private syncWorldMarkers(): void {
    if (!this.startLineGroup || !this.finishGate) return;
    this.startLineGroup.position.z = this.playerDistance;
    this.startLineGroup.visible = this.playerDistance < 28;

    const finishZ = -(RACE_DISTANCE - this.playerDistance);
    this.finishGate.position.z = finishZ;
    this.finishGate.visible = finishZ > -230 && finishZ < 45;

    for (const m of this.distanceMarkers) {
      const mz = -(m.distanceMark - this.playerDistance);
      m.mesh.position.z = mz;
      m.mesh.visible = mz > -200 && mz < 24;
    }

    for (const rz of this.relayZones) {
      const zz = -(rz.handoverMark - this.playerDistance);
      rz.group.position.z = zz;
      rz.group.visible = zz > -220 && zz < 30;
    }

    for (const tm of this.waitingTeammates) {
      if (tm.done) {
        tm.rig.root.visible = false;
        continue;
      }
      const tz = -(tm.handoverMark - this.playerDistance);
      const offsetX = tm.lane === 1 ? 0.62 : tm.lane === 0 ? -0.52 : 0.52;
      tm.rig.root.position.set(LANE_X[tm.lane] + offsetX, 0, tz);
      tm.rig.root.visible = tz > -200 && tz < 22;
    }
  }

  private resetRace(): void {
    this.playerDistance = 0;
    this.playerSpeed = 0;
    this.playerStamina = 100;
    this.playerHoldingSprint = false;
    this.playerBurstTimer = 0;
    this.playerFatigueTimer = 0;
    this.playerStride = 0;
    this.playerFinishTime = null;
    this.playerRank = 1;
    this.topSpeedKmh = 0;
    this.elapsedTime = 0;

    this.playerLeg = 1;
    this.handoverIndex = 0;
    this.handoverPhase = 'inactive';
    this.handoverRating = null;
    this.handoverStaminaGain = 0;
    this.handoverFeedbackTimer = 0;
    this.handoverBoostTimer = 0;
    this.perfectHandovers = 0;

    // Restore Leg 1 jersey colors & baton visibility
    setRunnerJerseyColors(
      this.playerRig,
      PLAYER_TEAM_ROSTER[0].jacket,
      PLAYER_TEAM_ROSTER[0].stripe
    );
    this.playerRig.baton.visible = this.phase !== 'menu' && this.raceMode === 'relay';

    this.playerRig.root.position.set(LANE_X[1], 0, 0);
    this.playerRig.root.rotation.set(0, 0, 0);

    for (const tm of this.waitingTeammates) {
      tm.done = false;
      tm.rig.root.visible = true;
    }

    this.rivals.forEach((r, idx) => {
      const roster = RIVAL_TEAM_ROSTERS[r.id];
      r.distance = 0;
      r.speed = 0;
      r.stamina = 100;
      r.sprinting = true;
      r.fatigued = false;
      r.finishTime = null;
      r.leg = 1;
      r.handoverIndex = 0;
      r.handoverBoostTimer = 0;
      r.name = this.raceMode === 'relay' ? `Tim ${roster[0].name}` : roster[0].name;
      r.color = roster[0].cssColor;
      setRunnerJerseyColors(r.rig, roster[0].jacket, roster[0].stripe);
      r.rig.baton.visible = this.raceMode === 'relay';

      // Adaptive rival tier scales smoothly with player's average Gym skill level (0..4)
      const avgLevel = (this.skills.speed + this.skills.stamina + this.skills.acceleration) / 3;
      const tier = Math.max(0, avgLevel - 1);
      const variance = (Math.random() - 0.5) * 0.85;

      r.targetSprint = (idx === 0 ? 20.9 : 21.3) + tier * 0.56 + variance;
      r.targetCruise = (idx === 0 ? 13.6 : 13.4) + tier * 0.28 + variance * 0.4;
      r.sprintThreshold = Math.max(40, (idx === 0 ? 54 : 62) - tier * 3.5 + Math.random() * 12);
      r.recoverThreshold = Math.max(10, (idx === 0 ? 18 : 14) - tier * 1.5 + Math.random() * 8);
      r.surgeBias = Math.random() * Math.PI * 2;
      r.rig.root.position.set(LANE_X[r.lane], 0, 0);
      r.rig.root.rotation.set(0, 0, 0);
    });

    this.clearTrailPool();
    this.syncWorldMarkers();
  }

  private getDisplayedAura(): AuraId {
    if (this.phase === 'menu' && this.hubSceneMode === 'shop' && this.previewAura !== null) {
      return this.previewAura;
    }
    return this.activeAura;
  }

  private syncSceneMode(): void {
    const inMenu = this.phase === 'menu';
    const inHome = inMenu && this.hubSceneMode === 'home';
    const inGym = inMenu && this.hubSceneMode === 'gym';
    const inShop = inMenu && this.hubSceneMode === 'shop';

    this.renderer.domElement.style.cursor = 'default';
    this.clearParticles();
    this.clearTrailPool();

    if (inMenu) {
      this.playerRig.baton.visible = false;
      setRunnerJerseyColors(
        this.playerRig,
        PLAYER_TEAM_ROSTER[0].jacket,
        PLAYER_TEAM_ROSTER[0].stripe
      );
    }

    if (inHome) {
      this.disposeGymRoom();
      this.disposeShopRoom();
      this.disposeRaceWorld();
      const hub = this.ensureHubRoom();
      (this.scene.background as THREE.Color).setHex(0x1b1f32);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x1b1f32);
        this.scene.fog.density = 0.032;
      }
      this.playerRig.root.position.set(0, hub.podiumTopY, 0);
      this.playerRig.root.rotation.set(0, Math.PI, 0);
      const podMat = hub.podiumRing.material as THREE.MeshBasicMaterial;
      podMat.color.setHex(
        this.activeAura === 'none' ? 0xf59e0b : getAuraDef(this.activeAura).colorNum
      );
      this.hubCamShiftX = this.hubDrawerOpen ? 1.15 : 0;
      this.camera.position.set(0.3 + this.hubCamShiftX, 1.85, 4.95);
      this.camera.lookAt(this.hubCamShiftX, 1.05, 0);
      this.updateCameraFovForAspect(this.camera.aspect);
    } else if (inGym) {
      this.disposeHubRoom();
      this.disposeShopRoom();
      this.disposeRaceWorld();
      const gym = this.ensureGymRoom();
      (this.scene.background as THREE.Color).setHex(0x1d2234);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x1d2234);
        this.scene.fog.density = 0.024;
      }
      if (this.selectedGymStation) {
        const st = gym.stations[this.selectedGymStation];
        this.playerRig.root.position.copy(st.runnerPos);
        this.playerRig.root.rotation.set(0, st.runnerRotY, 0);
        this.camera.position.copy(st.camPos);
        this.camera.lookAt(st.camLook);
      } else {
        this.playerRig.root.position.set(-0.35, 0, 0.35);
        this.playerRig.root.rotation.set(0, Math.PI + 0.55, 0);
        this.camera.position.set(-4.65, 3.35, 5.15);
        this.camera.lookAt(0.45, 0.9, -1.25);
      }
      this.updateCameraFovForAspect(this.camera.aspect);
      this.emitGymMarkers();
    } else if (inShop) {
      this.disposeHubRoom();
      this.disposeGymRoom();
      this.disposeRaceWorld();
      const shop = this.ensureShopRoom();
      (this.scene.background as THREE.Color).setHex(0x1b192d);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x1b192d);
        this.scene.fog.density = 0.024;
      }
      this.playerRig.root.position.copy(shop.fittingPos);
      this.playerRig.root.rotation.set(0, Math.PI, 0);
      this.camera.position.set(0, 2.35, 5.75);
      this.camera.lookAt(0, 1.12, -1.35);
      this.updateCameraFovForAspect(this.camera.aspect);
      this.applyAuraVisuals(this.getDisplayedAura(), false);
      this.emitShopMarkers();
    } else {
      this.disposeHubRoom();
      this.disposeGymRoom();
      this.disposeShopRoom();
      this.ensureRaceWorld();
      (this.scene.background as THREE.Color).setHex(0x3a324f);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x463a52);
        this.scene.fog.density = 0.008;
      }
      this.playerRig.root.position.set(LANE_X[1], 0, 0);
      this.playerRig.root.rotation.set(0, 0, 0);
      this.camera.position.set(0, 4.2, 8.1);
      this.camera.lookAt(0, 1.55, -16);
      this.updateCameraFovForAspect(this.camera.aspect);
      this.applyAuraVisuals(this.activeAura, false);
    }

    // Release cached render-list entries from disposed room geometry/materials
    this.renderer.renderLists.dispose();
  }

  public setHubDrawerOpen(open: boolean): void {
    this.hubDrawerOpen = open;
  }

  public setHubSceneMode(mode: 'home' | 'gym' | 'shop'): void {
    if (this.hubSceneMode === mode) return;
    this.hubSceneMode = mode;
    this.hoveredGymStation = null;
    this.hoveredShopAura = null;
    if (mode !== 'gym') {
      this.selectedGymStation = null;
    }
    if (mode !== 'shop') {
      this.previewAura = null;
    }
    this.syncSceneMode();
    if (mode !== 'shop') {
      this.applyAuraVisuals(this.activeAura, false);
    }
  }

  public setShopCallbacks(
    onAuraSelect: (auraId: AuraId) => void,
    onMarkersUpdate: (
      positions: Record<AuraId, { x: number; y: number; visible: boolean }>
    ) => void
  ): void {
    this.onShopAuraSelect = onAuraSelect;
    this.onShopMarkersUpdate = onMarkersUpdate;
    if (this.phase === 'menu' && this.hubSceneMode === 'shop') {
      this.emitShopMarkers();
    }
  }

  public setPreviewAura(auraId: AuraId | null): void {
    this.previewAura = auraId;
    const targetAura = auraId ?? this.activeAura;
    this.applyAuraVisuals(targetAura, auraId !== null && auraId !== 'none');
    if (this.shopRoom && this.phase === 'menu' && this.hubSceneMode === 'shop') {
      const def = getAuraDef(targetAura);
      const fitMat = this.shopRoom.fittingRing.material as THREE.MeshBasicMaterial;
      fitMat.color.setHex(targetAura === 'none' ? 0xfbbf24 : def.colorNum);
      this.shopMarkerTimer = 0.04;
    }
  }

  public setSelectedGymStation(station: GymStationId | null): void {
    this.selectedGymStation = station;
    if (station && this.gymRoom && this.phase === 'menu' && this.hubSceneMode === 'gym') {
      this.audio.unlock();
      this.audio.playNavClick();
      const st = this.gymRoom.stations[station];
      this.emitParticles(st.runnerPos.x, st.runnerPos.y + 0.35, st.runnerPos.z, 5, 2, 1.3, 1.8);
    }
    this.gymMarkerTimer = 0.05;
  }

  public setGymCallbacks(
    onStationSelect: (station: GymStationId) => void,
    onMarkersUpdate: (
      positions: Record<GymStationId, { x: number; y: number; visible: boolean }>
    ) => void
  ): void {
    this.onGymStationSelect = onStationSelect;
    this.onGymMarkersUpdate = onMarkersUpdate;
    if (this.phase === 'menu' && this.hubSceneMode === 'gym') {
      this.emitGymMarkers();
    }
  }

  private raycastGymStation(clientX: number, clientY: number): GymStationId | null {
    if (!this.gymRoom) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this._pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(this._pointerNdc, this.camera);
    const hits = this._raycaster.intersectObjects(this.gymRoom.hitTargets, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.gymStation as GymStationId) ?? null;
  }

  private raycastShopAura(clientX: number, clientY: number): AuraId | null {
    if (!this.shopRoom) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this._pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(this._pointerNdc, this.camera);
    const hits = this._raycaster.intersectObjects(this.shopRoom.hitTargets, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.shopAura as AuraId) ?? null;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.phase !== 'menu' || this.hubSceneMode === 'home') return;
    this.gymPointerDownX = e.clientX;
    this.gymPointerDownY = e.clientY;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.phase !== 'menu' || this.hubSceneMode === 'home') return;
    if (this.hubSceneMode === 'gym') {
      const hit = this.raycastGymStation(e.clientX, e.clientY);
      this.hoveredGymStation = hit;
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'default';
    } else if (this.hubSceneMode === 'shop') {
      const hit = this.raycastShopAura(e.clientX, e.clientY);
      this.hoveredShopAura = hit;
      this.renderer.domElement.style.cursor = hit ? 'pointer' : 'default';
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.phase !== 'menu' || this.hubSceneMode === 'home') return;
    const dx = e.clientX - this.gymPointerDownX;
    const dy = e.clientY - this.gymPointerDownY;
    if (dx * dx + dy * dy > 144) return; // Ignore drag gestures
    if (this.hubSceneMode === 'gym') {
      const hit = this.raycastGymStation(e.clientX, e.clientY);
      if (hit) {
        this.setSelectedGymStation(hit);
        this.onGymStationSelect?.(hit);
      }
    } else if (this.hubSceneMode === 'shop') {
      const hit = this.raycastShopAura(e.clientX, e.clientY);
      if (hit) {
        this.audio.unlock();
        this.audio.playNavClick();
        this.setPreviewAura(hit);
        this.onShopAuraSelect?.(hit);
      }
    }
  }

  private emitShopMarkers(): void {
    if (!this.onShopMarkersUpdate || !this.shopRoom) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const result = {} as Record<AuraId, { x: number; y: number; visible: boolean }>;
    for (const id of this.shopRoom.displayIds) {
      this._projVec.copy(this.shopRoom.pedestals[id].anchorPos);
      this._projVec.project(this.camera);
      const visible =
        this._projVec.z >= -1 &&
        this._projVec.z <= 1 &&
        this._projVec.x >= -1.05 &&
        this._projVec.x <= 1.05 &&
        this._projVec.y >= -1.05 &&
        this._projVec.y <= 1.05;
      result[id] = {
        x: (this._projVec.x * 0.5 + 0.5) * rect.width,
        y: (-this._projVec.y * 0.5 + 0.5) * rect.height,
        visible,
      };
    }
    this.onShopMarkersUpdate(result);
  }

  private emitGymMarkers(): void {
    if (!this.onGymMarkersUpdate || !this.gymRoom) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ids: GymStationId[] = ['speed', 'stamina', 'acceleration', 'drill'];
    const result = {} as Record<GymStationId, { x: number; y: number; visible: boolean }>;

    for (const id of ids) {
      this._projVec.copy(this.gymRoom.stations[id].anchorPos);
      this._projVec.project(this.camera);
      const visible =
        this._projVec.z >= -1 &&
        this._projVec.z <= 1 &&
        this._projVec.x >= -1.05 &&
        this._projVec.x <= 1.05 &&
        this._projVec.y >= -1.05 &&
        this._projVec.y <= 1.05;
      result[id] = {
        x: (this._projVec.x * 0.5 + 0.5) * rect.width,
        y: (-this._projVec.y * 0.5 + 0.5) * rect.height,
        visible,
      };
    }
    this.onGymMarkersUpdate(result);
  }

  // ===== Public UI Actions =====

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public playNavClick(): void {
    this.audio.unlock();
    this.audio.playNavClick();
  }

  public playUpgradeSfx(): void {
    this.audio.unlock();
    this.audio.playUpgrade();
  }

  public playCoinBuySfx(): void {
    this.audio.unlock();
    this.audio.playCoinBuy();
  }

  public playEquipSfx(): void {
    this.audio.unlock();
    this.audio.playEquip();
  }

  public playErrorBuzzSfx(): void {
    this.audio.unlock();
    this.audio.playErrorBuzz();
  }

  public forceRender(): void {
    if (this.disposed || this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  public setRaceMode(mode: RaceMode): void {
    this.raceMode = mode;
    this.emitHud();
  }

  public startGame(mode?: RaceMode): void {
    this.audio.unlock();
    this.audio.setSprintLoop(false, false);
    this.audio.playStartRace();
    const nextMode = mode ?? this.raceMode;
    if (nextMode !== this.raceMode) {
      this.raceMode = nextMode;
      this.disposeRaceWorld();
    }
    this.hubSceneMode = 'home';
    this.selectedGymStation = null;
    this.previewAura = null;
    this.phase = 'countdown';
    this.countdownTimer = 2.65;
    this.countdownGoTimer = 0;
    this.lastCountdownLabel = null;
    this.syncSceneMode();
    this.resetRace();
    this.lastTime = performance.now();
    this.emitHud();
  }

  public togglePause(): void {
    this.audio.unlock();
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.playerHoldingSprint = false;
      this.audio.setSprintLoop(false, false);
      this.audio.playNavClick();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.audio.playNavClick();
      this.emitHud();
    }
  }

  public goToMenu(): void {
    this.audio.setSprintLoop(false, false);
    this.phase = 'menu';
    this.hubSceneMode = 'home';
    this.selectedGymStation = null;
    this.previewAura = null;
    this.resetRace();
    this.syncSceneMode();
    this.lastTime = performance.now();
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    saveMuted(next);
    if (!next) {
      this.audio.playNavClick();
    }
    this.emitHud();
  }

  public applyLoadout(skills: SkillLevels, auraId: AuraId): void {
    const changedAura = this.activeAura !== auraId;
    this.skills = { ...skills };
    this.activeAura = auraId;
    this.applyAuraVisuals(
      this.getDisplayedAura(),
      this.auraReady && changedAura && this.phase === 'menu'
    );
  }

  private applyAuraVisuals(auraId: AuraId, triggerPreviewBurst: boolean): void {
    const def = getAuraDef(auraId);
    const visible = auraId !== 'none';
    this.auraGroup.visible = visible;

    if (this.hubRoom) {
      const podMat = this.hubRoom.podiumRing.material as THREE.MeshBasicMaterial;
      podMat.color.setHex(visible ? def.colorNum : 0xf59e0b);
    }

    if (this.shopRoom) {
      const fitMat = this.shopRoom.fittingRing.material as THREE.MeshBasicMaterial;
      fitMat.color.setHex(visible ? def.colorNum : 0xfbbf24);
    }

    if (!visible) {
      this.clearTrailPool();
      return;
    }

    const isVoid = auraId === 'shadow_void';
    const blending = isVoid ? THREE.NormalBlending : THREE.AdditiveBlending;

    const glowMat = this.auraGlowPool.material as THREE.MeshBasicMaterial;
    glowMat.color.setHex(def.colorNum);
    glowMat.blending = blending;
    glowMat.opacity = isVoid ? 0.48 : auraId === 'neon_cyan' ? 0.56 : 0.62;
    glowMat.needsUpdate = true;

    const outerMat = this.auraRingOuter.material as THREE.MeshBasicMaterial;
    outerMat.color.setHex(def.colorNum);
    outerMat.blending = blending;
    outerMat.opacity = isVoid ? 0.88 : 0.8;
    outerMat.needsUpdate = true;

    const innerMat = this.auraRingInner.material as THREE.MeshBasicMaterial;
    innerMat.color.setHex(def.secondaryColorNum);
    innerMat.blending = blending;
    innerMat.opacity = isVoid ? 0.68 : 0.55;
    innerMat.needsUpdate = true;

    const haloMat = this.auraHaloRing.material as THREE.MeshBasicMaterial;
    haloMat.color.setHex(isVoid ? def.colorNum : def.secondaryColorNum);
    haloMat.blending = blending;
    haloMat.opacity = isVoid ? 0.86 : 0.72;
    haloMat.needsUpdate = true;

    for (let i = 0; i < this.auraBands.length; i++) {
      const bm = this.auraBands[i].material as THREE.MeshBasicMaterial;
      bm.color.setHex(i % 2 === 0 ? def.colorNum : def.secondaryColorNum);
      bm.blending = blending;
      bm.opacity = isVoid ? 0.85 : 0.82;
      bm.needsUpdate = true;
    }

    this.trailPrimaryMat.color.setHex(def.colorNum);
    this.trailPrimaryMat.blending = blending;
    this.trailPrimaryMat.opacity = isVoid ? 0.78 : 0.86;
    this.trailPrimaryMat.needsUpdate = true;

    this.trailSecondaryMat.color.setHex(def.secondaryColorNum);
    this.trailSecondaryMat.blending = blending;
    this.trailSecondaryMat.opacity = isVoid ? 0.72 : 0.78;
    this.trailSecondaryMat.needsUpdate = true;

    if (triggerPreviewBurst) {
      this.clearTrailPool();
      this.auraPreviewTimer = 0.72;
      this.emitAuraTrail(8, 1.35, 0.75);
    }
  }

  public triggerPumpPulse(
    success: boolean,
    chargeStep = 0,
    isSetBonus = false
  ): void {
    this.audio.unlock();
    this.audio.playPump(success, chargeStep, isSetBonus);
    if (success) {
      this.pumpPulseTimer = 0.42;
      this.emitParticles(
        this.playerRig.root.position.x,
        this.playerRig.root.position.y + 0.35,
        this.playerRig.root.position.z + 0.15,
        isSetBonus ? 12 : 6,
        2,
        1.8,
        2.5
      );
      this.emitAuraTrail(isSetBonus ? 8 : 5, 1.35, 0.65);
    }
  }

  private completePlayerHandover(rating: 'perfect' | 'good' | 'miss'): void {
    const handoverMark = RELAY_HANDOVER_POINTS[this.handoverIndex];
    this.handoverPhase = 'inactive';
    this.handoverIndex++;
    this.playerLeg = Math.min(3, this.playerLeg + 1) as 1 | 2 | 3;

    const nextDef = PLAYER_TEAM_ROSTER[this.playerLeg - 1];
    setRunnerJerseyColors(this.playerRig, nextDef.jacket, nextDef.stripe);

    // Hide the waiting teammate who just grabbed the baton and started running
    for (const tm of this.waitingTeammates) {
      if (tm.teamId === 'player' && tm.handoverMark === handoverMark) {
        tm.done = true;
        tm.rig.root.visible = false;
      }
    }

    this.handoverRating = rating;
    this.handoverFeedbackTimer = 1.45;
    const accelBonus = (this.skills.acceleration - 1) * 0.055;

    if (rating === 'perfect') {
      this.perfectHandovers++;
      this.handoverStaminaGain = 55;
      this.playerStamina = Math.min(100, this.playerStamina + 55);
      this.playerFatigueTimer = 0;
      this.playerBurstTimer = 1.05 + accelBonus;
      this.handoverBoostTimer = 0.9;
      this.playerSpeed = Math.max(this.playerSpeed, BURST_SPEED + 1.4);
      this.audio.playHandover('perfect');
      this.emitParticles(LANE_X[1], 0.85, 0.15, 16, 2, 3.2, 3.6);
      this.emitAuraTrail(10, 1.9, 0.85);
    } else if (rating === 'good') {
      this.handoverStaminaGain = 35;
      this.playerStamina = Math.min(100, this.playerStamina + 35);
      this.playerFatigueTimer = 0;
      this.playerBurstTimer = 0.72 + accelBonus;
      this.handoverBoostTimer = 0.45;
      this.playerSpeed = Math.max(this.playerSpeed, SPRINT_SPEED + 2.2);
      this.audio.playHandover('good');
      this.emitParticles(LANE_X[1], 0.7, 0.15, 9, 0, 2.4, 2.8);
      this.emitAuraTrail(7, 1.55, 0.7);
    } else {
      this.handoverStaminaGain = 15;
      this.playerStamina = Math.min(100, this.playerStamina + 15);
      this.playerBurstTimer = 0;
      this.handoverBoostTimer = 0;
      this.playerSpeed = Math.max(FATIGUE_SPEED + 1.5, this.playerSpeed * 0.86);
      this.audio.playHandover('miss');
    }

    this.emitHud();
  }

  public setSprintHold(active: boolean): void {
    if (active) {
      this.audio.unlock();
      if (this.phase !== 'playing') {
        this.playerHoldingSprint = false;
        return;
      }
      if (!this.playerHoldingSprint) {
        this.playerHoldingSprint = true;

        // Re-holding inside the Relay handover zone triggers the baton exchange boost!
        if (
          this.raceMode === 'relay' &&
          this.handoverPhase === 'ready_rehold' &&
          this.handoverIndex < RELAY_HANDOVER_POINTS.length
        ) {
          const mark = RELAY_HANDOVER_POINTS[this.handoverIndex];
          const sweetStart = mark - RELAY_SWEET_EARLY;
          const sweetEnd = mark + RELAY_SWEET_LATE;
          const isPerfect =
            this.playerDistance >= sweetStart && this.playerDistance <= sweetEnd;
          this.completePlayerHandover(isPerfect ? 'perfect' : 'good');
          return;
        }

        // Pressing sprint with healthy stamina fires an explosive BURST kick scaled by Acceleration level
        if (this.playerFatigueTimer <= 0 && this.playerStamina >= 22) {
          const burstBonusDuration = (this.skills.acceleration - 1) * 0.05;
          this.playerBurstTimer = 0.48 + burstBonusDuration;
          this.playerStamina = Math.max(0, this.playerStamina - 6);
          this.audio.playBoost();
          this.emitParticles(LANE_X[1], 0.25, 0.35, 7, 2, 2.0, 2.2);
          this.emitAuraTrail(7, 1.78, 0.72);
        }
      }
    } else {
      const wasHolding = this.playerHoldingSprint;
      this.playerHoldingSprint = false;
      this.playerBurstTimer = 0;
      this.audio.setSprintLoop(false, false);

      // Releasing inside the Relay handover zone arms the re-hold boost window
      if (
        this.phase === 'playing' &&
        this.raceMode === 'relay' &&
        this.handoverPhase === 'armed'
      ) {
        this.handoverPhase = 'ready_rehold';
        this.audio.playHandoverReady();
        this.emitHud();
      } else if (wasHolding && this.phase === 'playing') {
        this.audio.playSprintRelease();
      }
    }
  }

  // ===== Event Handlers (Desktop Space & Pause only; NO swipe/A-D/jump/slide) =====

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.updateCameraFovForAspect(width / height);
    this.renderer.setSize(width, height);
  }

  public setMenuSpaceBlocked(blocked: boolean): void {
    this.menuSpaceBlocked = blocked;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      if (this.phase === 'menu' && this.menuSpaceBlocked) {
        return;
      }
      e.preventDefault();
      if (this.phase === 'menu' || this.phase === 'finished') {
        if (!e.repeat) this.startGame();
      } else if (this.phase === 'playing') {
        this.setSprintHold(true);
      }
      return;
    }

    if (e.repeat) return;
    const key = e.key.toLowerCase();

    if (key === 'p' || key === 'escape') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
    } else if (key === 'enter' && (this.phase === 'menu' || this.phase === 'finished')) {
      this.startGame();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      e.preventDefault();
      this.setSprintHold(false);
    }
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.contextLost = true;
  }

  private handleContextRestored(): void {
    this.contextLost = false;
    this.lastTime = performance.now();
  }

  // ===== Simulation =====

  private scrollScenery(moveDist: number): void {
    if (!this.raceTextures) return;
    this.raceTextures.asphalt.offset.y += moveDist * 0.057;
    this.raceTextures.kanstin.offset.y += moveDist * 0.1;
    this.raceTextures.sidewalk.offset.y += moveDist * 0.114;

    const recycleBefore = 28;
    for (const seg of this.sideSegments) {
      seg.z += moveDist;
      if (seg.z > recycleBefore) {
        seg.z -= WORLD_LOOP_LENGTH;
      }
      seg.group.position.z = seg.z;
    }
  }

  private animateRunner(
    rig: RunnerRig,
    stride: number,
    intensity: number, // 0 = idle, 0.5 = jog, 1 = sprint, 1.3 = burst
    dt: number
  ): void {
    const running = intensity > 0.1;
    const bobAmp = running ? 0.05 + intensity * 0.055 : 0;
    const targetY = 0.92 + (running ? Math.abs(Math.sin(stride)) * bobAmp : 0);
    rig.body.position.y = THREE.MathUtils.damp(rig.body.position.y, targetY, 18, dt);

    const targetPitch = running ? 0.14 + intensity * 0.16 : 0.03;
    rig.body.rotation.x = THREE.MathUtils.damp(rig.body.rotation.x, targetPitch, 14, dt);

    if (running) {
      const swing = Math.sin(stride) * Math.min(1.22, 0.68 + intensity * 0.42);
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.96;
      rig.rightArm.rotation.x = swing * 0.96;
    } else {
      const breath = Math.sin(stride * 0.35);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.08, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.08, 10, dt);
      rig.leftArm.rotation.x = breath * 0.06 - 0.14;
      rig.rightArm.rotation.x = -breath * 0.06 - 0.14;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale * ratio);
    }
  }

  private buildRunnersProgress(): RunnerProgress[] {
    const bima = this.rivals[0];
    const sari = this.rivals[1];
    const playerDef = PLAYER_TEAM_ROSTER[this.playerLeg - 1];
    const bimaLeg = bima?.leg ?? 1;
    const sariLeg = sari?.leg ?? 1;
    const bimaDef = RIVAL_TEAM_ROSTERS.bima[bimaLeg - 1];
    const sariDef = RIVAL_TEAM_ROSTERS.sari[sariLeg - 1];

    const list: RunnerProgress[] = [
      {
        id: 'bima',
        name: this.raceMode === 'relay' ? 'Tim Bima' : 'Bima',
        activeRunnerName: bimaDef.name,
        leg: bimaLeg,
        color: this.raceMode === 'relay' ? bimaDef.cssColor : '#0d9488',
        distance: Math.min(RACE_DISTANCE, bima?.distance ?? 0),
        progress: Math.min(1, (bima?.distance ?? 0) / RACE_DISTANCE),
        finishTime: bima?.finishTime ?? null,
      },
      {
        id: 'player',
        name: this.raceMode === 'relay' ? 'Tim Kamu' : 'Kamu',
        activeRunnerName: playerDef.name,
        leg: this.playerLeg,
        color: this.raceMode === 'relay' ? playerDef.cssColor : '#e04236',
        distance: Math.min(RACE_DISTANCE, this.playerDistance),
        progress: Math.min(1, this.playerDistance / RACE_DISTANCE),
        finishTime: this.playerFinishTime,
      },
      {
        id: 'sari',
        name: this.raceMode === 'relay' ? 'Tim Sari' : 'Sari',
        activeRunnerName: sariDef.name,
        leg: sariLeg,
        color: this.raceMode === 'relay' ? sariDef.cssColor : '#d97706',
        distance: Math.min(RACE_DISTANCE, sari?.distance ?? 0),
        progress: Math.min(1, (sari?.distance ?? 0) / RACE_DISTANCE),
        finishTime: sari?.finishTime ?? null,
      },
    ];
    return list;
  }

  private getSortedStandings(runners: RunnerProgress[]): RunnerProgress[] {
    return [...runners].sort((a, b) => {
      if (a.finishTime !== null && b.finishTime !== null) {
        return a.finishTime - b.finishTime;
      }
      if (a.finishTime !== null) return -1;
      if (b.finishTime !== null) return 1;
      return b.distance - a.distance;
    });
  }

  private updateRivals(dt: number): void {
    for (const r of this.rivals) {
      if (r.finishTime !== null) {
        // Gentle cool-down jog past finish line
        r.speed = THREE.MathUtils.damp(r.speed, 6.5, 2.2, dt);
        r.distance += r.speed * dt;
        r.stridePhase += dt * (r.speed * 0.6);
        const relZ = -(r.distance - this.playerDistance);
        r.rig.root.position.set(LANE_X[r.lane], 0, relZ);
        this.animateRunner(r.rig, r.stridePhase, 0.35, dt);
        continue;
      }

      // Rival AI baton handover at 100m & 200m in Relay mode
      if (
        this.raceMode === 'relay' &&
        r.handoverIndex < RELAY_HANDOVER_POINTS.length &&
        r.distance >= RELAY_HANDOVER_POINTS[r.handoverIndex]
      ) {
        const mark = RELAY_HANDOVER_POINTS[r.handoverIndex];
        r.handoverIndex++;
        r.leg = Math.min(3, r.leg + 1) as 1 | 2 | 3;
        const nextDef = RIVAL_TEAM_ROSTERS[r.id][r.leg - 1];
        setRunnerJerseyColors(r.rig, nextDef.jacket, nextDef.stripe);
        r.color = nextDef.cssColor;
        r.fatigued = false;
        r.sprinting = true;
        const qualityRoll = Math.random();
        if (qualityRoll > 0.35) {
          r.stamina = Math.min(100, r.stamina + 48);
          r.handoverBoostTimer = 0.72;
        } else {
          r.stamina = Math.min(100, r.stamina + 28);
          r.speed *= 0.94;
        }
        for (const tm of this.waitingTeammates) {
          if (tm.teamId === r.id && tm.handoverMark === mark) {
            tm.done = true;
            tm.rig.root.visible = false;
          }
        }
      }

      if (r.handoverBoostTimer > 0) {
        r.handoverBoostTimer = Math.max(0, r.handoverBoostTimer - dt);
      }

      const finalKick = r.distance >= RACE_DISTANCE - 52;
      if (r.fatigued) {
        r.sprinting = false;
        r.stamina += dt * 24;
        if (r.stamina >= 38) r.fatigued = false;
      } else if (finalKick && r.stamina > 3) {
        r.sprinting = true;
      } else if (r.sprinting) {
        if (r.stamina <= r.recoverThreshold) {
          r.sprinting = false;
        }
      } else if (r.stamina >= r.sprintThreshold) {
        r.sprinting = true;
      }

      if (r.sprinting) {
        const tier = Math.max(
          0,
          (this.skills.speed + this.skills.stamina + this.skills.acceleration) / 3 - 1
        );
        r.stamina -= dt * Math.max(14.5, (finalKick ? 19 : 21.5) - tier * 1.1);
        if (r.stamina <= 0) {
          r.stamina = 0;
          r.fatigued = true;
          r.sprinting = false;
        }
      } else {
        const tier = Math.max(
          0,
          (this.skills.speed + this.skills.stamina + this.skills.acceleration) / 3 - 1
        );
        r.stamina = Math.min(100, r.stamina + dt * (22 + tier * 1.5));
      }

      const rhythm = Math.sin(this.elapsedTime * 1.15 + r.surgeBias) * 0.7;
      const relayBoost = r.handoverBoostTimer > 0 ? 2.4 : 0;
      const targetSpeed = r.fatigued
        ? FATIGUE_SPEED + 0.6
        : r.sprinting
          ? r.targetSprint + rhythm + (finalKick ? 1.0 : 0) + relayBoost
          : r.targetCruise + rhythm * 0.4 + relayBoost;

      r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 4.2, dt);
      r.distance += r.speed * dt;

      if (r.distance >= RACE_DISTANCE && r.finishTime === null) {
        r.finishTime = this.elapsedTime;
      }

      r.stridePhase += dt * (r.speed * 0.64);
      const relZ = -(r.distance - this.playerDistance);
      r.rig.root.position.set(LANE_X[r.lane], 0, relZ);
      this.animateRunner(
        r.rig,
        r.stridePhase,
        r.fatigued ? 0.35 : r.sprinting ? 1.0 : 0.55,
        dt
      );
    }
  }

  private updateAuraAnimation(dt: number): void {
    if (!this.auraGroup.visible) return;
    if (this.auraPreviewTimer > 0) {
      this.auraPreviewTimer = Math.max(0, this.auraPreviewTimer - dt);
    }

    const now = performance.now() * 0.001;
    const isPlayingSprint =
      this.phase === 'playing' &&
      this.playerHoldingSprint &&
      this.playerFatigueTimer <= 0 &&
      this.playerStamina > 0.5;
    const isBursting = isPlayingSprint && this.playerBurstTimer > 0;
    const energized = isPlayingSprint || this.pumpPulseTimer > 0 || this.auraPreviewTimer > 0;

    const glowMat = this.auraGlowPool.material as THREE.MeshBasicMaterial;
    const baseScale = isBursting ? 1.38 : isPlayingSprint ? 1.16 : energized ? 1.2 : 1.0;
    const shownAura = this.getDisplayedAura();

    if (shownAura === 'fajar_emas') {
      this.auraGroup.rotation.y += dt * (isBursting ? 5.4 : energized ? 3.5 : 1.85);
      const shimmer = 1 + Math.sin(now * 6.5) * 0.08;
      this.auraRingOuter.scale.setScalar(baseScale * shimmer);
      this.auraRingInner.scale.setScalar(baseScale * (1.03 + Math.cos(now * 5.5) * 0.06));
      this.auraHaloRing.rotation.set(Math.PI / 2.15, now * 1.4, Math.sin(now * 2.2) * 0.16);
      this.auraHaloRing.position.y = 1.02 + Math.sin(now * 3.8) * 0.1;
      this.auraHaloRing.scale.setScalar(baseScale * 1.06);
      glowMat.opacity = isBursting ? 0.88 : isPlayingSprint ? 0.72 : 0.56;
      this.auraGlowPool.scale.setScalar(baseScale * shimmer * 1.18);
      for (let i = 0; i < this.auraBands.length; i++) {
        const band = this.auraBands[i];
        const lift = (now * (isBursting ? 1.7 : 0.95) + i * 0.16) % 1;
        const angle = (i / this.auraBands.length) * Math.PI * 2;
        const r = 0.78 * (isBursting ? 1.15 : 1);
        band.position.set(Math.cos(angle) * r, 0.3 + lift * 1.3, Math.sin(angle) * r);
        const s = (1.1 - lift * 0.45) * (isBursting ? 1.32 : 1);
        band.scale.set(s * 0.9, s * 1.5, s * 0.9);
        band.rotation.set(0, -angle, 0);
      }
    } else if (shownAura === 'neon_cyan') {
      this.auraGroup.rotation.y += dt * (isBursting ? 7.2 : energized ? 4.8 : 2.5);
      const flick = 1 + Math.sin(now * 16) * 0.05;
      this.auraRingOuter.scale.setScalar(baseScale * flick);
      this.auraRingInner.scale.setScalar(baseScale * (1 + Math.cos(now * 12) * 0.06));
      this.auraHaloRing.rotation.set(Math.PI / 2 + Math.sin(now * 4.5) * 0.22, now * 2.5, 0);
      this.auraHaloRing.position.y = 0.96 + Math.sin(now * 6) * 0.08;
      this.auraHaloRing.scale.setScalar(baseScale * 0.95);
      glowMat.opacity = isBursting ? 0.85 : isPlayingSprint ? 0.68 : 0.48;
      this.auraGlowPool.scale.setScalar(baseScale * 1.08);
      for (let i = 0; i < this.auraBands.length; i++) {
        const band = this.auraBands[i];
        const angle = (i / this.auraBands.length) * Math.PI * 2;
        const r = 0.78 * (isBursting ? 1.15 : 1);
        band.position.set(Math.cos(angle) * r, 0.52 + (i % 3) * 0.26, Math.sin(angle) * r);
        band.scale.set(isBursting ? 1.1 : 0.8, isBursting ? 1.85 : 1.35, 0.8);
        band.rotation.set(0, -angle, 0.14);
      }
    } else if (shownAura === 'solar_flare') {
      this.auraGroup.rotation.y += dt * (isBursting ? 5.6 : energized ? 3.8 : 1.8);
      const flare = 1 + Math.sin(now * 8.5) * 0.09;
      this.auraRingOuter.scale.setScalar(baseScale * flare);
      this.auraRingInner.scale.setScalar(baseScale * (1.02 + Math.sin(now * 11) * 0.08));
      this.auraHaloRing.rotation.set(Math.PI / 2, 0, now * 3.0);
      this.auraHaloRing.position.y = 0.52 + ((now * 1.1) % 1.05);
      this.auraHaloRing.scale.setScalar(baseScale * (0.85 + Math.sin(now * 6) * 0.16));
      glowMat.opacity = isBursting ? 0.88 : isPlayingSprint ? 0.72 : 0.52;
      this.auraGlowPool.scale.setScalar(baseScale * flare * 1.15);
      for (let i = 0; i < this.auraBands.length; i++) {
        const band = this.auraBands[i];
        const progress = (now * (isBursting ? 2.1 : 1.25) + i * 0.17) % 1;
        const angle = (i / this.auraBands.length) * Math.PI * 2;
        const r = (0.72 + progress * 0.2) * (isBursting ? 1.16 : 1);
        band.position.set(Math.cos(angle) * r, 0.28 + progress * 1.35, Math.sin(angle) * r);
        const s = (1.15 - progress * 0.6) * (isBursting ? 1.35 : 1);
        band.scale.set(s, s * 1.45, s);
        band.rotation.set(progress * 1.2, angle, 0);
      }
    } else if (shownAura === 'shadow_void') {
      this.auraGroup.rotation.y -= dt * (isBursting ? 4.8 : energized ? 3.2 : 1.4);
      const breath = 1 + Math.sin(now * 3.8) * 0.06;
      this.auraRingOuter.scale.setScalar(baseScale * breath);
      this.auraRingInner.scale.setScalar(baseScale * (0.96 - Math.sin(now * 4.2) * 0.06));
      this.auraHaloRing.rotation.set(Math.PI * 0.32, now * 2.2, Math.PI * 0.18);
      this.auraHaloRing.position.y = 1.02 + Math.sin(now * 2.8) * 0.1;
      this.auraHaloRing.scale.setScalar(baseScale * 1.1);
      glowMat.opacity = isBursting ? 0.68 : isPlayingSprint ? 0.56 : 0.44;
      this.auraGlowPool.scale.setScalar(baseScale * 1.22);
      for (let i = 0; i < this.auraBands.length; i++) {
        const band = this.auraBands[i];
        const angle = (i / this.auraBands.length) * Math.PI * 2;
        const r = (0.8 + Math.sin(now * 3 + i) * 0.1) * (isBursting ? 1.18 : 1);
        band.position.set(Math.cos(angle) * r, 0.72 + Math.sin(now * 3.4 + i * 1.1) * 0.32, Math.sin(angle) * r);
        const s = isBursting ? 1.55 : 1.2;
        band.scale.set(s, s, s);
        band.rotation.set(now * 1.8 + i, now * 1.4, now * 1.1);
      }
    } else {
      // jade_pulse: rhythmic expanding emerald pulse wave
      this.auraGroup.rotation.y += dt * (isBursting ? 4.6 : energized ? 3.1 : 1.5);
      const wave = (now * (isBursting ? 1.8 : 1.05)) % 1;
      this.auraRingOuter.scale.setScalar(baseScale * (0.85 + wave * 0.42));
      this.auraRingInner.scale.setScalar(baseScale * (1.0 + Math.sin(now * 5.2) * 0.08));
      this.auraHaloRing.rotation.set(Math.PI / 2, 0, 0);
      this.auraHaloRing.position.y = 0.85 + Math.sin(now * 4.2) * 0.22;
      this.auraHaloRing.scale.setScalar(baseScale * (0.88 + Math.sin(now * 5.2) * 0.14));
      glowMat.opacity = isBursting ? 0.84 : isPlayingSprint ? 0.66 : 0.48;
      this.auraGlowPool.scale.setScalar(baseScale * (1.05 + Math.sin(now * 4.5) * 0.14));
      for (let i = 0; i < this.auraBands.length; i++) {
        const band = this.auraBands[i];
        const angle = (i / this.auraBands.length) * Math.PI * 2;
        const r = (0.7 + Math.sin(now * 5 + i * 0.5) * 0.18) * (isBursting ? 1.2 : 1);
        band.position.set(Math.cos(angle) * r, 0.56 + Math.sin(now * 4 + i * 0.9) * 0.24, Math.sin(angle) * r);
        const s = isBursting ? 1.35 : 1.0;
        band.scale.set(s, s * 1.3, s);
        band.rotation.set(0, -angle, 0);
      }
    }
  }

  private stepSimulation(dt: number): void {
    this.updateParticles(dt);
    this.updateAuraAnimation(dt);

    if (this.phase === 'menu') {
      this.menuOrbitTime += dt;

      if (this.hubSceneMode === 'gym' && this.gymRoom) {
        const beltSpeed =
          this.selectedGymStation === 'speed'
            ? 1.85
            : this.hoveredGymStation === 'speed'
              ? 0.9
              : 0.25;
        this.gymRoom.treadmillBeltTex.offset.y -= dt * beltSpeed;

        // Pulse interactive floor rings
        const ringIds: GymStationId[] = ['speed', 'stamina', 'acceleration', 'drill'];
        for (const id of ringIds) {
          const ring = this.gymRoom.rings[id];
          const mat = ring.material as THREE.MeshBasicMaterial;
          const isSel = this.selectedGymStation === id;
          const isHov = this.hoveredGymStation === id;
          mat.opacity = isSel
            ? 0.92
            : isHov
              ? 0.78
              : 0.34 + Math.sin(this.menuOrbitTime * 3.0) * 0.08;
          const sc = isSel
            ? 1.04 + Math.sin(this.menuOrbitTime * 5.2) * 0.04
            : isHov
              ? 1.03
              : 1.0;
          ring.scale.setScalar(sc);
        }

        // Move & animate runner inside the Gym room
        if (this.selectedGymStation) {
          const st = this.gymRoom.stations[this.selectedGymStation];
          this._runnerTarget.copy(st.runnerPos);
          this.playerRig.root.position.lerp(this._runnerTarget, 1 - Math.exp(-7 * dt));
          this.playerRig.root.rotation.y = THREE.MathUtils.damp(
            this.playerRig.root.rotation.y,
            st.runnerRotY,
            6.5,
            dt
          );
          this._camTarget.copy(st.camPos);
          this._lookTarget.copy(st.camLook);
        } else {
          this._runnerTarget.set(-0.35, 0, 0.35);
          this.playerRig.root.position.lerp(this._runnerTarget, 1 - Math.exp(-5.5 * dt));
          this.playerRig.root.rotation.y = THREE.MathUtils.damp(
            this.playerRig.root.rotation.y,
            Math.PI + 0.55 + Math.sin(this.menuOrbitTime * 0.5) * 0.14,
            5.0,
            dt
          );
          const sway = Math.sin(this.menuOrbitTime * 0.28) * 0.26;
          this._camTarget.set(-4.65 + sway, 3.35, 5.15);
          this._lookTarget.set(0.45, 0.9, -1.25);
        }

        if (this.pumpPulseTimer > 0) {
          this.pumpPulseTimer = Math.max(0, this.pumpPulseTimer - dt);
          this.playerStride += dt * 14;
          this.animateRunner(this.playerRig, this.playerStride, 1.15, dt);
        } else if (this.selectedGymStation === 'speed') {
          this.playerStride += dt * 10.5;
          this.animateRunner(this.playerRig, this.playerStride, 0.78, dt);
        } else {
          this.playerStride += dt * 4.2;
          this.animateRunner(this.playerRig, this.playerStride, 0, dt);
        }

        this.updateTrailParticles(dt, 0.22);
        this.camera.position.lerp(this._camTarget, 1 - Math.exp(-5.0 * dt));
        this.camera.lookAt(this._lookTarget);

        this.gymMarkerTimer -= dt;
        if (this.gymMarkerTimer <= 0) {
          this.gymMarkerTimer = 0.05;
          this.emitGymMarkers();
        }
        return;
      }

      if (this.hubSceneMode === 'shop' && this.shopRoom) {
        const displayAura = this.getDisplayedAura();
        // Animate all 5 glowing boutique pedestals
        for (const id of this.shopRoom.displayIds) {
          const p = this.shopRoom.pedestals[id];
          const isPrev = displayAura === id;
          const isHov = this.hoveredShopAura === id;
          const bob = Math.sin(this.menuOrbitTime * 2.4 + p.pedestalPos.x) * 0.09;
          p.orb.position.y = 1.48 + bob;
          p.orb.rotation.y += dt * (isPrev ? 2.4 : isHov ? 1.7 : 0.9);
          p.orb.scale.setScalar(isPrev ? 1.26 : isHov ? 1.12 : 1.0);
          p.halo.position.y = 1.48 + bob;
          p.halo.rotation.z += dt * (isPrev ? 3.2 : 1.5);
          p.halo.scale.setScalar(isPrev ? 1.28 : isHov ? 1.12 : 1.0);
          const fgMat = p.floorGlow.material as THREE.MeshBasicMaterial;
          fgMat.opacity = isPrev ? 0.92 : isHov ? 0.72 : 0.34;
          p.floorGlow.scale.setScalar(isPrev ? 1.16 : isHov ? 1.08 : 1.0);
        }

        // Runner stands proudly on the center fitting pad live-previewing the aura
        this.playerRig.root.position.copy(this.shopRoom.fittingPos);
        this.playerRig.root.rotation.y = Math.PI + Math.sin(this.menuOrbitTime * 0.55) * 0.24;
        this.playerStride += dt * 4.2;
        this.animateRunner(this.playerRig, this.playerStride, 0, dt);

        this.updateTrailParticles(dt, 0.22);
        if (displayAura !== 'none') {
          this.trailEmitAccum += dt;
          if (this.trailEmitAccum >= 0.14) {
            this.trailEmitAccum = 0;
            this.emitAuraTrail(1, this.previewAura !== null ? 0.9 : 0.65, 0.52);
          }
        }

        const sway = Math.sin(this.menuOrbitTime * 0.24) * 0.35;
        this._camTarget.set(sway, 2.38, 5.75);
        this._lookTarget.set(0, 1.12, -1.35);
        this.camera.position.lerp(this._camTarget, 1 - Math.exp(-5.0 * dt));
        this.camera.lookAt(this._lookTarget);

        this.shopMarkerTimer -= dt;
        if (this.shopMarkerTimer <= 0) {
          this.shopMarkerTimer = 0.05;
          this.emitShopMarkers();
        }
        return;
      }

      // ===== BERANDA CHARACTER STUDIO ROOM =====
      if (!this.hubRoom) return;
      this.playerRig.root.position.set(0, this.hubRoom.podiumTopY, 0);
      if (this.pumpPulseTimer > 0) {
        this.pumpPulseTimer = Math.max(0, this.pumpPulseTimer - dt);
        this.playerStride += dt * 13.5;
        this.animateRunner(this.playerRig, this.playerStride, 1.05, dt);
        this.playerRig.root.rotation.y = Math.PI + Math.sin(this.menuOrbitTime * 6) * 0.08;
      } else {
        this.playerStride += dt * 4.2;
        this.animateRunner(this.playerRig, this.playerStride, 0, dt);
        this.playerRig.root.rotation.y = Math.PI + Math.sin(this.menuOrbitTime * 0.55) * 0.18;
      }

      // Gentle upward aura particles around the podium in the hub room
      this.updateTrailParticles(dt, 0.25);
      if (this.activeAura !== 'none') {
        this.trailEmitAccum += dt;
        const menuInterval = this.pumpPulseTimer > 0 ? 0.06 : 0.18;
        if (this.trailEmitAccum >= menuInterval) {
          this.trailEmitAccum = 0;
          this.emitAuraTrail(1, this.pumpPulseTimer > 0 ? 0.95 : 0.62, 0.52);
        }
      }

      // Landscape studio framing: shift character cleanly left when Aura drawer opens on right
      const targetShift = this.hubDrawerOpen ? 1.15 : 0;
      this.hubCamShiftX = THREE.MathUtils.damp(this.hubCamShiftX, targetShift, 5.5, dt);
      const swayX = Math.sin(this.menuOrbitTime * 0.35) * 0.32;
      this._camTarget.set(swayX + this.hubCamShiftX, 1.78, 4.95);
      this.camera.position.lerp(this._camTarget, 1 - Math.exp(-6.0 * dt));
      this._lookTarget.set(this.hubCamShiftX, 1.02, 0);
      this.camera.lookAt(this._lookTarget);
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      let label: CountdownLabel = null;
      if (this.countdownTimer > 1.75) label = '3';
      else if (this.countdownTimer > 0.9) label = '2';
      else if (this.countdownTimer > 0.0) label = '1';
      else {
        label = 'GAS!';
        this.phase = 'playing';
        this.countdownGoTimer = 0.72;
        this.playerSpeed = CRUISE_SPEED;
        for (const r of this.rivals) {
          r.speed = CRUISE_SPEED;
        }
        this.audio.playCountdown('GAS!');
        this.emitParticles(LANE_X[1], 0.25, 0.3, 8, 0, 2.2, 2.4);
        this.emitHud();
      }

      if (label !== this.lastCountdownLabel && label !== 'GAS!') {
        this.lastCountdownLabel = label;
        this.audio.playCountdown(label);
        this.emitHud();
      }

      this.playerStride += dt * 5.2;
      this.animateRunner(this.playerRig, this.playerStride, 0, dt);
      for (const r of this.rivals) {
        r.stridePhase += dt * 4.8;
        this.animateRunner(r.rig, r.stridePhase, 0, dt);
      }

      this._camTarget.set(0, 4.2, 8.1);
      this.camera.position.lerp(this._camTarget, 1 - Math.exp(-4.5 * dt));
      this._lookTarget.set(0, 1.55, -16);
      this.camera.lookAt(this._lookTarget);
      return;
    }

    if (this.phase === 'paused') return;

    if (this.phase === 'finished') {
      // Celebratory cool-down jog past the 300m gate
      this.playerSpeed = THREE.MathUtils.damp(this.playerSpeed, 5.2, 2.0, dt);
      const coastDist = this.playerSpeed * dt;
      this.playerDistance += coastDist;
      this.scrollScenery(coastDist);
      this.updateTrailParticles(dt, this.playerSpeed * 0.85);
      this.syncWorldMarkers();
      this.playerStride += dt * (this.playerSpeed * 0.55);
      this.animateRunner(this.playerRig, this.playerStride, 0.3, dt);
      for (const r of this.rivals) {
        r.speed = THREE.MathUtils.damp(r.speed, 4.8, 2.0, dt);
        r.distance += r.speed * dt;
        r.stridePhase += dt * (r.speed * 0.55);
        r.rig.root.position.set(LANE_X[r.lane], 0, -(r.distance - this.playerDistance));
        this.animateRunner(r.rig, r.stridePhase, 0.3, dt);
      }
      this._camTarget.set(1.2, 3.6, 7.2);
      this.camera.position.lerp(this._camTarget, 1 - Math.exp(-2.8 * dt));
      this.camera.lookAt(0, 1.5, -6);
      return;
    }

    // ===== PLAYING (Straight 3-Lane 300m Sprint or Estafet Relay) =====
    this.elapsedTime += dt;
    if (this.countdownGoTimer > 0) {
      this.countdownGoTimer = Math.max(0, this.countdownGoTimer - dt);
    }
    if (this.handoverFeedbackTimer > 0) {
      this.handoverFeedbackTimer = Math.max(0, this.handoverFeedbackTimer - dt);
    }
    if (this.handoverBoostTimer > 0) {
      this.handoverBoostTimer = Math.max(0, this.handoverBoostTimer - dt);
    }

    if (this.playerFatigueTimer > 0) {
      this.playerFatigueTimer = Math.max(0, this.playerFatigueTimer - dt);
      this.playerBurstTimer = 0;
    }

    const canSprint = this.playerHoldingSprint && this.playerFatigueTimer <= 0 && this.playerStamina > 0.5;
    const isBursting = canSprint && this.playerBurstTimer > 0;

    const speedSkillBonus = (this.skills.speed - 1) * 0.6;
    const accelSkillBonus = (this.skills.acceleration - 1) * 0.85;
    const accelDampBonus = (this.skills.acceleration - 1) * 0.9;
    const staminaDrainReduction = (this.skills.stamina - 1) * 2.0;
    const staminaRegenBonus = (this.skills.stamina - 1) * 2.4;

    if (isBursting) {
      this.playerBurstTimer = Math.max(0, this.playerBurstTimer - dt);
      this.playerStamina = Math.max(0, this.playerStamina - dt * Math.max(18, 28 - staminaDrainReduction));
    } else if (canSprint) {
      this.playerStamina = Math.max(0, this.playerStamina - dt * Math.max(14, 23.5 - staminaDrainReduction));
    } else {
      const regenRate = (this.playerFatigueTimer > 0 ? 18 : 24) + staminaRegenBonus;
      this.playerStamina = Math.min(100, this.playerStamina + dt * regenRate);
    }

    if (this.playerStamina <= 0 && this.playerFatigueTimer <= 0) {
      this.playerFatigueTimer = 1.15;
      this.playerBurstTimer = 0;
      this.audio.setSprintLoop(false, false);
      this.audio.playFatigue();
    }

    this.audio.setSprintLoop(canSprint, isBursting || this.handoverBoostTimer > 0);

    const handoverBonusSpeed = this.handoverBoostTimer > 0 ? 2.6 : 0;
    const targetSpeed =
      this.playerFatigueTimer > 0
        ? FATIGUE_SPEED
        : isBursting
          ? BURST_SPEED + accelSkillBonus + handoverBonusSpeed
          : canSprint
            ? SPRINT_SPEED + speedSkillBonus + handoverBonusSpeed
            : CRUISE_SPEED + speedSkillBonus * 0.3;

    this.playerSpeed = THREE.MathUtils.damp(
      this.playerSpeed,
      targetSpeed,
      (isBursting ? 7.5 : 4.6) + accelDampBonus,
      dt
    );

    const speedKmh = Math.round(this.playerSpeed * 1.45);
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;

    const moveDist = this.playerSpeed * dt;
    this.playerDistance += moveDist;
    this.scrollScenery(moveDist);
    this.syncWorldMarkers();

    // Gentle warm-up jog animation on waiting Relay teammates
    if (this.raceMode === 'relay') {
      for (const tm of this.waitingTeammates) {
        if (!tm.done && tm.rig.root.visible) {
          this.animateRunner(tm.rig, this.elapsedTime * 7 + tm.lane, 0.32, dt);
        }
      }

      // Check Relay handover zone entry / miss
      if (this.handoverIndex < RELAY_HANDOVER_POINTS.length) {
        const mark = RELAY_HANDOVER_POINTS[this.handoverIndex];
        const zoneStart = mark - RELAY_ZONE_EARLY;
        const zoneEnd = mark + RELAY_ZONE_LATE;

        if (this.playerDistance >= zoneStart && this.playerDistance <= zoneEnd) {
          if (this.handoverPhase === 'inactive') {
            this.handoverPhase = this.playerHoldingSprint ? 'armed' : 'ready_rehold';
            this.emitHud();
          }
        } else if (this.playerDistance > zoneEnd) {
          this.completePlayerHandover('miss');
        }
      }
    }

    // Stride animation & rhythmic footstep sound
    const prevSin = Math.sin(this.playerStride);
    this.playerStride += dt * (this.playerSpeed * 0.65);
    const currSin = Math.sin(this.playerStride);
    if (Math.sign(prevSin) !== Math.sign(currSin)) {
      this.playerFootstepToggle = !this.playerFootstepToggle;
      if (this.playerFootstepToggle) {
        this.audio.playFootstep();
      }
      if (isBursting && Math.random() < 0.6) {
        this.emitParticles(LANE_X[1], 0.14, 0.3, 2, 2, 1.4, 1.8);
      }
    }

    const animIntensity =
      this.playerFatigueTimer > 0 ? 0.32 : isBursting ? 1.28 : canSprint ? 1.0 : 0.52;
    this.playerRig.root.position.set(LANE_X[1], 0, 0);
    this.animateRunner(this.playerRig, this.playerStride, animIntensity, dt);

    // Pooled aura trail particles along the player's straight lane (thicker during Sprint Burst)
    this.updateTrailParticles(dt, this.playerSpeed * 0.92);
    if (this.activeAura !== 'none') {
      this.trailEmitAccum += dt;
      if (isBursting && this.trailEmitAccum >= 0.018) {
        this.trailEmitAccum = 0;
        this.emitAuraTrail(2, 1.75, 0.72);
      } else if (canSprint && this.trailEmitAccum >= 0.036) {
        this.trailEmitAccum = 0;
        this.emitAuraTrail(1, 1.05, 0.54);
      } else if (this.playerFatigueTimer <= 0 && this.trailEmitAccum >= 0.11) {
        this.trailEmitAccum = 0;
        this.emitAuraTrail(1, 0.62, 0.42);
      }
    }

    // Update 2 AI rivals strictly in their own straight lanes
    this.updateRivals(dt);

    // Dynamic chase camera FOV widening on sprint & burst
    const baseFov = this.camera.aspect < 0.75 ? 68 : this.camera.aspect < 1.1 ? 64 : 58;
    const targetFov = baseFov + (isBursting ? 9 : canSprint ? 4.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6.5, dt);
      this.camera.updateProjectionMatrix();
    }

    this._camTarget.set(0, isBursting ? 3.9 : 4.2, isBursting ? 8.55 : canSprint ? 8.2 : 7.7);
    this.camera.position.lerp(this._camTarget, 1 - Math.exp(-7.5 * dt));
    this._lookTarget.set(0, 1.55, -18);
    this.camera.lookAt(this._lookTarget);

    // Check 300m Finish Line
    if (this.playerDistance >= RACE_DISTANCE) {
      this.playerDistance = RACE_DISTANCE;
      this.playerFinishTime = this.elapsedTime;
      this.playerHoldingSprint = false;
      this.playerBurstTimer = 0;
      this.handoverPhase = 'inactive';

      const runners = this.buildRunnersProgress();
      const standings = this.getSortedStandings(runners);
      this.playerRank = (standings.findIndex((r) => r.id === 'player') + 1) as 1 | 2 | 3;

      this.phase = 'finished';
      this.audio.setSprintLoop(false, false);
      this.audio.playFinish(this.playerRank);
      this.emitParticles(LANE_X[1], 1.3, 0, 20, 2, 4.5, 5.2);
      this.onRaceFinish({
        mode: this.raceMode,
        rank: this.playerRank,
        distance: RACE_DISTANCE,
        finishTime: Number(this.playerFinishTime.toFixed(2)),
        topSpeedKmh: this.topSpeedKmh,
        perfectHandovers: this.perfectHandovers,
        totalHandovers: this.raceMode === 'relay' ? RELAY_HANDOVER_POINTS.length : 0,
        standings,
      });
      this.emitHud();
      return;
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private buildHandoverHudState(): HandoverHudState {
    const idx = Math.min(this.handoverIndex, RELAY_HANDOVER_POINTS.length - 1);
    const mark = RELAY_HANDOVER_POINTS[idx];
    const zoneStart = mark - RELAY_ZONE_EARLY;
    const zoneEnd = mark + RELAY_ZONE_LATE;
    const sweetStart = mark - RELAY_SWEET_EARLY;
    const sweetEnd = mark + RELAY_SWEET_LATE;
    const rawProgress = (this.playerDistance - zoneStart) / (zoneEnd - zoneStart);
    return {
      phase: this.handoverPhase,
      zoneStart,
      zoneEnd,
      sweetStart,
      sweetEnd,
      progress: Math.max(0, Math.min(1, rawProgress)),
      lastRating: this.handoverRating,
      lastStaminaGain: this.handoverStaminaGain,
      feedbackTimer: this.handoverFeedbackTimer,
    };
  }

  private emitHud(): void {
    const runners = this.buildRunnersProgress();
    const standings = this.getSortedStandings(runners);
    const liveRank =
      this.phase === 'finished'
        ? this.playerRank
        : ((standings.findIndex((r) => r.id === 'player') + 1) as 1 | 2 | 3);

    let countdown: CountdownLabel = null;
    if (this.phase === 'countdown') {
      countdown = this.lastCountdownLabel;
    } else if (this.phase === 'playing' && this.countdownGoTimer > 0) {
      countdown = 'GAS!';
    }

    const canSprint =
      this.phase === 'playing' &&
      this.playerHoldingSprint &&
      this.playerFatigueTimer <= 0 &&
      this.playerStamina > 0.5;

    const activePlayer = PLAYER_TEAM_ROSTER[this.playerLeg - 1];

    this.onHudUpdate({
      phase: this.phase,
      mode: this.raceMode,
      countdown,
      rank: liveRank,
      distance: Math.min(RACE_DISTANCE, Math.floor(this.playerDistance)),
      raceDistance: RACE_DISTANCE,
      progress: Math.min(1, this.playerDistance / RACE_DISTANCE),
      leg: this.playerLeg,
      activeRunnerName: activePlayer.name,
      activeRunnerColor: activePlayer.cssColor,
      handover: this.buildHandoverHudState(),
      speedKmh: Math.round(this.playerSpeed * 1.45),
      topSpeedKmh: this.topSpeedKmh,
      stamina: Math.round(this.playerStamina),
      isSprinting: canSprint,
      isBursting: canSprint && this.playerBurstTimer > 0,
      isFatigued: this.playerFatigueTimer > 0,
      elapsedTime: this.elapsedTime,
      finishTime: this.playerFinishTime,
      muted: this.audio.isMuted(),
      runners,
      standings,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.contextLost) {
      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.boundContextLost);
    canvas.removeEventListener('webglcontextrestored', this.boundContextRestored);
    canvas.removeEventListener('pointerdown', this.boundPointerDown);
    canvas.removeEventListener('pointermove', this.boundPointerMove);
    canvas.removeEventListener('pointerup', this.boundPointerUp);

    this.disposeHubRoom();
    this.disposeGymRoom();
    this.disposeShopRoom();
    this.disposeRaceWorld();
    this.playerShadowTex.dispose();
    this.auraGlowTex.dispose();
    this.audio.dispose();
    this.particleGeo.dispose();
    this.particleMats.forEach((m) => m.dispose());
    this.trailGeo.dispose();
    this.trailPrimaryMat.dispose();
    this.trailSecondaryMat.dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    disposeObjectTree(this.scene);
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
