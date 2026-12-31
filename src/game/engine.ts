import * as THREE from 'three';
import { createHouseEnvironment } from './envMap';
import { SoundEngine } from './audio';
import {
  CAGE_POS,
  FLOOR_PLAN_POSTER,
  getRoomAt,
  NESTS,
  RAT_PROFILES,
  RAT_SPAWN_POINTS,
  resolveCircleCollisions,
  SABOTAGE_SPOTS,
} from './houseData';
import {
  buildHouseScene,
  createPlayerModel,
  createRatModel,
  createTrapModel,
  HouseBuildResult,
  PlayerRig,
  RatRig,
  TrapRig,
} from './models';
import { groundHeightAt, sampleMudField } from './noise';
import {
  createContactShadowTexture,
  createEmoteTexture,
  createFurTextures,
  createFurnitureWoodTextures,
  createTableclothTextures,
} from './textures';
import {
  CameraMode,
  GamePhase,
  GameSnapshot,
  MapMarker,
  NIGHT_CONFIGS,
  RatProfile,
  RatState,
  ToolId,
} from './types';

// Pre-allocated scratch math helpers (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();

interface RatEntity {
  profile: RatProfile;
  rig: RatRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  state: RatState;
  stateTimer: number;
  targetX: number;
  targetZ: number;
  targetSpotId: string | null;
  targetTrapId: string | null;
  targetNestId: string | null;
  animPhase: number;
  tunnelCooldown: number;
  tunnelHideTimer: number;
  exitNestId: string | null;
  squeakCooldown: number;
  cageSlot: number;
  emoteKind: string;
}

interface TrapEntity {
  id: string;
  x: number;
  z: number;
  rig: TrapRig;
  armed: boolean;
  caughtRatId: string | null;
  pulsePhase: number;
}

interface SabotageState {
  id: string;
  active: boolean;
  x: number;
  z: number;
  label: string;
  intensity: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale0: number;
  gravity: number;
}

const STORAGE_BEST_KEY = 'rat_catcher_house_best_v1';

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

export class RatGameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private sound = new SoundEngine();

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private house!: HouseBuildResult;
  private playerRig!: PlayerRig;
  private shadowTex!: THREE.CanvasTexture;
  private furTex!: { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  private clothTex!: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture };
  private propWoodTex!: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  private emoteTextures!: Record<'alert' | 'cheese' | 'stun' | 'heart' | 'nibble', THREE.CanvasTexture>;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private worldTime = 0;
  private snapshotAccum = 0;
  private currentDpr = 1;
  private maxDpr = 1.5;
  private fpsAccumTime = 0;
  private fpsFrameCount = 0;
  private dprCooldown = 2.0;
  private needsPausedRender = true;

  // Game state
  private phase: GamePhase = 'title';
  private night = 1;
  private chaos = 0;
  private stamina = 100;
  private elapsedSec = 0;
  private score = 0;
  private bestScore = 0;
  private activeTool: ToolId = 'net';
  private cameraMode: CameraMode = 'third';
  private showFloorPlan = false;
  private eventBanner = '';
  private eventBannerTimer = 0;
  private hint = '';
  private caughtByNet = 0;
  private caughtByTrap = 0;
  private repairsDone = 0;
  private cagedCount = 0;

  // Player kinematics
  private px = -2.5;
  private pz = 2.0;
  private pYaw = Math.PI; // facing north initially
  private camYaw = Math.PI;
  private camPitch = 0.28;
  private pWalkCycle = 0;
  private stepAccum = 0;
  private netSwingTimer = 0;
  private netCooldown = 0;
  private broomSwingTimer = 0;
  private broomCooldown = 0;
  private hitstopTimer = 0;
  private shakeStrength = 0;

  // Entities
  private rats: RatEntity[] = [];
  private traps: TrapEntity[] = [];
  private trapSeq = 0;
  private sabotages: Map<string, SabotageState> = new Map();
  private ratPings: Array<{ id: string; x: number; z: number; ttl: number; label: string }> = [];
  private particles: Particle[] = [];
  private particlePool: THREE.Mesh[] = [];
  private particleGeo!: THREE.DodecahedronGeometry;

  // Input state
  private heldKeys = new Set<string>();
  private dragging = false;
  private dragButton = 0;
  private dragMoved = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;
  private titleYawOffset = 0;
  private titlePitchOffset = 0;
  private activeCamPos = new THREE.Vector3();
  private activeCamLook = new THREE.Vector3();

  // Reusable listener refs for clean teardown
  private boundResize!: () => void;
  private boundKeyDown!: (e: KeyboardEvent) => void;
  private boundKeyUp!: (e: KeyboardEvent) => void;
  private boundBlur!: () => void;
  private boundPointerDown!: (e: PointerEvent) => void;
  private boundPointerMove!: (e: PointerEvent) => void;
  private boundPointerUp!: () => void;
  private boundContextMenu!: (e: MouseEvent) => void;
  private boundDblClick!: () => void;
  private boundPointerLockChange!: () => void;
  private boundPointerLockError!: () => void;
  private boundWheel!: (e: WheelEvent) => void;
  private boundVisibilityChange!: () => void;
  private camZoomDist = 5.4;

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    try {
      const saved = localStorage.getItem(STORAGE_BEST_KEY);
      if (saved) this.bestScore = parseInt(saved, 10) || 0;
    } catch {
      // ignore storage errors
    }

    this.initScene();
    this.initParticles();
    this.setupSabotages();
    this.spawnTitleRats();
    this.bindEvents();
    this.emitSnapshot(true);

    this.lastTime = performance.now();
    this.loop();
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.currentDpr = this.maxDpr;
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const bgHex = 0x12192b;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.0085);

    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.1, 125);

    // Scene-matched warm tungsten tavern + cool moonlit night PMREM reflections!
    this.scene.environment = createHouseEnvironment(this.renderer);
    this.scene.environmentIntensity = 1.18;

    // Clean sky-blue vs warm-wood bounce HemisphereLight for vibrant natural colour separation
    const hemi = new THREE.HemisphereLight(0x9bc2f4, 0x5a371e, 0.56);
    this.scene.add(hemi);

    // Cool-neutral moonlit directional key light casting crisp soft PCF shadows
    // Frustum tightly centered over both the full house AND the muddy yard + parked delivery car!
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    const key = new THREE.DirectionalLight(0xd8e6fa, 1.66);
    key.position.set(11, 19, 6);
    key.target.position.set(0.5, 0, -2.5);
    this.scene.add(key.target);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.width = shadowSize;
    key.shadow.mapSize.height = shadowSize;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 52;
    key.shadow.camera.left = -16.5;
    key.shadow.camera.right = 16.5;
    key.shadow.camera.top = 19.5;
    key.shadow.camera.bottom = -16.5;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.016;
    key.shadow.radius = 2.0;
    key.shadow.camera.updateProjectionMatrix();
    this.scene.add(key);

    // Secondary warm shadow-casting interior SpotLight over the Restaurant / Kitchen / Bar junction
    const interiorSpot = new THREE.SpotLight(0xffd28e, 48, 28, Math.PI * 0.42, 0.9, 1.6);
    interiorSpot.position.set(5.2, 6.4, -0.5);
    interiorSpot.target.position.set(5.2, 0, -0.5);
    this.scene.add(interiorSpot.target);
    if (!this.isSoftwareGl) {
      interiorSpot.castShadow = true;
      interiorSpot.shadow.mapSize.width = 1024;
      interiorSpot.shadow.mapSize.height = 1024;
      interiorSpot.shadow.camera.near = 1.2;
      interiorSpot.shadow.camera.far = 22;
      interiorSpot.shadow.focus = 0.85;
      interiorSpot.shadow.bias = -0.00022;
      interiorSpot.shadow.normalBias = 0.018;
      interiorSpot.shadow.radius = 2.2;
      interiorSpot.shadow.camera.updateProjectionMatrix();
    }
    this.scene.add(interiorSpot);

    // Cool moonlight rim DirectionalLight sculpting house, car, rats & chef silhouettes
    const rim = new THREE.DirectionalLight(0x88b9f8, 0.85);
    rim.position.set(-14, 15, -24);
    this.scene.add(rim);

    // Practical room tungsten bounce lights with physically based decay (inverse-square feel)
    const roomLights: Array<[number, number, number, number, number]> = [
      [-10.2, 3.1, -0.5, 0xffc676, 17], // Office (warms Floor Plan poster!)
      [-2.5, 3.2, -2.0, 0xffd192, 19], // Kitchen
      [9.6, 3.3, 0.2, 0xffbe68, 22], // Restaurant
      [-2.5, 3.0, 8.8, 0xffbe72, 15], // Storage / Cage
      [9.0, 3.0, 9.0, 0xcbe4ff, 12], // Toilet (cool contrast)
    ];
    roomLights.forEach(([x, y, z, col, intensity]) => {
      const pl = new THREE.PointLight(col, intensity, 16, 1.85);
      pl.position.set(x, y, z);
      this.scene.add(pl);
    });

    const maxAniso = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    this.shadowTex = createContactShadowTexture();
    this.furTex = createFurTextures(maxAniso, this.isSoftwareGl ? 128 : 256);
    this.clothTex = createTableclothTextures(maxAniso, this.isSoftwareGl ? 256 : 512);
    this.propWoodTex = createFurnitureWoodTextures(maxAniso, [142, 93, 51], this.isSoftwareGl ? 256 : 512);
    this.emoteTextures = {
      alert: createEmoteTexture('alert'),
      cheese: createEmoteTexture('cheese'),
      stun: createEmoteTexture('stun'),
      heart: createEmoteTexture('heart'),
      nibble: createEmoteTexture('nibble'),
    };

    this.house = buildHouseScene(maxAniso, this.isSoftwareGl);
    this.scene.add(this.house.group);

    this.playerRig = createPlayerModel(this.shadowTex, this.clothTex.normalMap, this.propWoodTex);
    this.playerRig.root.position.set(this.px, 0, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;
    this.scene.add(this.playerRig.root);

    // Initial dramatic title camera framing Lisa & Tom inspecting the Floor Plan poster!
    this.activeCamPos.set(FLOOR_PLAN_POSTER.x + 4.4, 1.75, FLOOR_PLAN_POSTER.z + 2.4);
    this.activeCamLook.set(FLOOR_PLAN_POSTER.x + 0.1, 1.25, FLOOR_PLAN_POSTER.z + 0.1);
    this.camera.position.copy(this.activeCamPos);
    this.camera.lookAt(this.activeCamLook);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initParticles(): void {
    this.particleGeo = new THREE.DodecahedronGeometry(0.1, 0);
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.particlePool.push(m);
    }
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count = 10, speed = 3.2): void {
    for (let i = 0; i < count; i++) {
      const mesh = this.particlePool.pop();
      if (!mesh) return;
      (mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      mesh.position.set(x, y, z);
      const scale0 = 0.55 + Math.random() * 0.9;
      mesh.scale.setScalar(scale0);
      mesh.visible = true;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.45 + Math.random() * 0.8);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * s,
        vy: 1.8 + Math.random() * 2.8,
        vz: Math.sin(a) * s,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.32,
        scale0,
        gravity: 9.8,
      });
    }
  }

  private setupSabotages(): void {
    this.sabotages.clear();
    SABOTAGE_SPOTS.forEach((spot) => {
      this.sabotages.set(spot.id, {
        id: spot.id,
        active: false,
        x: spot.x,
        z: spot.z,
        label: spot.label,
        intensity: 0,
      });
      const rig = this.house.sabotageRigs.get(spot.id);
      if (rig) {
        rig.messGroup.visible = false;
        rig.alertRing.visible = false;
        rig.beacon.visible = false;
      }
    });
  }

  private clearRatsAndTraps(): void {
    this.rats.forEach((r) => this.scene.remove(r.rig.group));
    this.rats = [];
    this.traps.forEach((t) => {
      this.scene.remove(t.rig.group);
      (t.rig.ring.material as THREE.Material).dispose();
    });
    this.traps = [];
    this.ratPings = [];
    this.cagedCount = 0;
  }

  // Stage Lisa & Tom admiring the Floor Plan poster in the Office for the live Title Screen!
  private spawnTitleRats(): void {
    this.clearRatsAndTraps();
    const lisa = this.createRatEntity(RAT_PROFILES[0], FLOOR_PLAN_POSTER.x + 1.55, FLOOR_PLAN_POSTER.z + 1.05);
    lisa.yaw = -Math.PI * 0.68;
    lisa.state = 'idle';
    lisa.rig.group.rotation.y = lisa.yaw;

    const tom = this.createRatEntity(RAT_PROFILES[1], FLOOR_PLAN_POSTER.x + 1.75, FLOOR_PLAN_POSTER.z + 0.05);
    tom.yaw = -Math.PI * 0.42;
    tom.state = 'idle';
    tom.rig.group.rotation.y = tom.yaw;

    // Bonus Pip peeking near the Office doorway
    const pip = this.createRatEntity(RAT_PROFILES[2], -7.4, -0.3);
    pip.yaw = -Math.PI / 2;
    pip.state = 'idle';
    pip.rig.group.rotation.y = pip.yaw;

    this.rats.push(lisa, tom, pip);
    this.playerRig.root.visible = false;
  }

  private createRatEntity(profile: RatProfile, x: number, z: number): RatEntity {
    const rig = createRatModel(profile, this.shadowTex, this.furTex);
    rig.group.position.set(x, 0, z);
    this.scene.add(rig.group);
    return {
      profile,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      state: 'scurry',
      stateTimer: 1.5 + Math.random() * 2.5,
      targetX: x,
      targetZ: z,
      targetSpotId: null,
      targetTrapId: null,
      targetNestId: null,
      animPhase: Math.random() * Math.PI * 2,
      tunnelCooldown: 0,
      tunnelHideTimer: 0,
      exitNestId: null,
      squeakCooldown: 2 + Math.random() * 4,
      cageSlot: 0,
      emoteKind: '',
    };
  }

  // === PUBLIC CONTROLS FOR REACT UI ===
  public startGame(nightNumber?: number): void {
    this.sound.unlock();
    this.sound.playUI();
    if (nightNumber !== undefined) {
      this.night = Math.max(1, Math.min(NIGHT_CONFIGS.length, nightNumber));
    }
    const cfg = NIGHT_CONFIGS[this.night - 1];

    this.clearRatsAndTraps();
    this.setupSabotages();

    this.phase = 'playing';
    this.chaos = 0;
    this.stamina = 100;
    this.elapsedSec = 0;
    this.score = 0;
    this.caughtByNet = 0;
    this.caughtByTrap = 0;
    this.repairsDone = 0;
    this.activeTool = 'net';
    this.showFloorPlan = false;
    this.setToolVisuals('net');

    // Reset player near Kitchen / Bar doorway facing Restaurant
    this.px = -1.2;
    this.pz = 1.6;
    this.pYaw = Math.PI * 0.48;
    this.camYaw = Math.PI * 0.48;
    this.camPitch = 0.3;
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.px, 0, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    this.netSwingTimer = 0;
    this.netCooldown = 0;
    this.broomSwingTimer = 0;
    this.broomCooldown = 0;
    this.heldKeys.clear();

    // Spawn rats across distinct rooms
    const spawns = [...RAT_SPAWN_POINTS].sort(() => Math.random() - 0.5);
    for (let i = 0; i < cfg.ratCount; i++) {
      const sp = spawns[i % spawns.length];
      const profile = RAT_PROFILES[i % RAT_PROFILES.length];
      const rat = this.createRatEntity(profile, sp.x, sp.z);
      this.pickNextRatTarget(rat);
      this.rats.push(rat);
    }

    // Place one friendly starter banner
    this.flashBanner(`Night ${cfg.night}: ${cfg.title} — Catch all ${cfg.ratCount} rats!`);
    this.emitSnapshot(true);
  }

  public setPhase(phase: GamePhase): void {
    this.sound.unlock();
    if (phase === 'title') {
      this.phase = 'title';
      this.showFloorPlan = false;
      this.releasePointerLock();
      this.setupSabotages();
      this.spawnTitleRats();
    } else if (phase === 'paused') {
      if (this.phase === 'playing') {
        this.phase = 'paused';
        this.needsPausedRender = true;
        this.releasePointerLock();
      }
    } else if (phase === 'playing') {
      if (this.phase === 'paused') {
        this.phase = 'playing';
      }
    }
    this.emitSnapshot(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') this.setPhase('paused');
    else if (this.phase === 'paused') this.setPhase('playing');
  }

  public selectTool(tool: ToolId): void {
    this.sound.unlock();
    this.sound.playUI();
    this.activeTool = tool;
    this.setToolVisuals(tool);
    this.emitSnapshot(true);
  }

  public toggleCameraMode(): void {
    this.sound.unlock();
    this.sound.playUI();
    if (this.cameraMode === 'third') {
      this.cameraMode = 'first';
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.5, 0.7);
      this.flashBanner('1st-Person Camera — Drag or press L for Free Mouse Look');
    } else if (this.cameraMode === 'first') {
      this.cameraMode = 'orbit';
      this.camPitch = Math.max(0.58, this.camPitch);
      this.camZoomDist = Math.max(7.8, this.camZoomDist);
      this.flashBanner('Orbit Camera — Drag mouse to rotate 360° · Scroll to zoom');
    } else {
      this.cameraMode = 'third';
      this.camPitch = 0.3;
      this.camZoomDist = 5.4;
      this.flashBanner('3rd-Person Camera — Drag or press L to rotate');
    }
    this.playerRig.bodyGroup.visible = this.cameraMode !== 'first';
    this.emitSnapshot(true);
  }

  public togglePointerLock(): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      } else {
        const result = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            this.flashBanner('Hold & drag mouse anywhere to rotate camera');
            this.emitSnapshot(true);
          });
        }
      }
    } catch {
      this.flashBanner('Hold & drag mouse anywhere to rotate camera');
      this.emitSnapshot(true);
    }
  }

  private updateCanvasCursor(): void {
    if (!this.renderer?.domElement) return;
    if (this.pointerLocked) this.renderer.domElement.style.cursor = 'none';
    else if (this.dragging) this.renderer.domElement.style.cursor = 'grabbing';
    else if (this.phase === 'playing' || this.phase === 'title') this.renderer.domElement.style.cursor = 'grab';
    else this.renderer.domElement.style.cursor = 'default';
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitSnapshot(true);
  }

  public toggleFloorPlan(): void {
    this.sound.unlock();
    this.sound.playUI();
    this.showFloorPlan = !this.showFloorPlan;
    this.emitSnapshot(true);
  }

  public triggerPrimaryAction(): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    if (this.activeTool === 'net') this.swingNet();
    else if (this.activeTool === 'trap') this.placeTrap();
    else this.swingBroom();
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();

    // 1. Check nearby sprung trap with a caught rat!
    for (const t of this.traps) {
      if (!t.armed && t.caughtRatId) {
        const d = Math.hypot(t.x - this.px, t.z - this.pz);
        if (d < 2.2) {
          const rat = this.rats.find((r) => r.profile.id === t.caughtRatId);
          if (rat) {
            this.captureRat(rat, 'trap');
          }
          this.removeTrap(t.id);
          return;
        }
      }
    }

    // 2. Check nearby stunned rat (instant grab!)
    for (const r of this.rats) {
      if (r.state === 'stunned' || r.state === 'trapped') {
        const d = Math.hypot(r.x - this.px, r.z - this.pz);
        if (d < 2.2) {
          this.captureRat(r, r.state === 'trapped' ? 'trap' : 'net');
          if (r.targetTrapId) this.removeTrap(r.targetTrapId);
          return;
        }
      }
    }

    // 3. Check nearby sabotaged hotspot (repair mess!)
    for (const s of this.sabotages.values()) {
      if (s.active && Math.hypot(s.x - this.px, s.z - this.pz) < 2.4) {
        this.repairSabotage(s);
        return;
      }
    }

    // 4. Otherwise pick up armed trap if standing right over it, OR place a trap!
    for (const t of this.traps) {
      if (t.armed && Math.hypot(t.x - this.px, t.z - this.pz) < 1.35) {
        this.removeTrap(t.id);
        this.sound.playUI();
        this.flashBanner('Picked up Cheese Trap');
        this.emitSnapshot(true);
        return;
      }
    }

    this.placeTrap();
  }

  private setToolVisuals(tool: ToolId): void {
    this.playerRig.netGroup.visible = tool === 'net';
    this.playerRig.trapHoldGroup.visible = tool === 'trap';
    this.playerRig.broomGroup.visible = tool === 'broom';
  }

  private flashBanner(text: string): void {
    this.eventBanner = text;
    this.eventBannerTimer = 2.6;
  }

  private swingNet(): void {
    if (this.netCooldown > 0) return;
    this.netCooldown = 0.56;
    this.netSwingTimer = 0.36;
    this.sound.playNetSwoosh();

    // Small forward lunge feel!
    const fx = Math.sin(this.pYaw);
    const fz = Math.cos(this.pYaw);
    const lunged = resolveCircleCollisions(this.px + fx * 0.65, this.pz + fz * 0.65, 0.42);
    this.px = lunged.x;
    this.pz = lunged.z;

    // Net catch check centered slightly ahead of player
    const hitX = this.px + fx * 1.45;
    const hitZ = this.pz + fz * 1.45;
    let caughtAny = false;
    for (const r of this.rats) {
      if (r.state === 'caged' || r.tunnelHideTimer > 0) continue;
      const dist = Math.hypot(r.x - hitX, r.z - hitZ);
      const catchRadius = r.state === 'stunned' || r.state === 'trapped' ? 2.15 : 1.78;
      if (dist < catchRadius) {
        const method = r.state === 'trapped' ? 'trap' : 'net';
        if (r.targetTrapId) this.removeTrap(r.targetTrapId);
        this.captureRat(r, method);
        caughtAny = true;
        break; // crisp single-rat scoop per swing!
      }
    }
    if (!caughtAny) {
      this.spawnBurst(hitX, 0.25, hitZ, 0xe8d5b5, 5, 1.8);
    }
  }

  private swingBroom(): void {
    if (this.broomCooldown > 0) return;
    this.broomCooldown = 0.65;
    this.broomSwingTimer = 0.38;
    this.sound.playBroomSweep();

    const fx = Math.sin(this.pYaw);
    const fz = Math.cos(this.pYaw);
    const hitX = this.px + fx * 1.3;
    const hitZ = this.pz + fz * 1.3;
    this.spawnBurst(hitX, 0.2, hitZ, 0xf2d179, 8, 2.6);

    // Stun nearby scurrying rats!
    for (const r of this.rats) {
      if (r.state === 'caged' || r.state === 'trapped' || r.tunnelHideTimer > 0) continue;
      if (Math.hypot(r.x - hitX, r.z - hitZ) < 2.2) {
        r.state = 'stunned';
        r.stateTimer = 3.2;
        r.targetSpotId = null;
        this.sound.playBonk();
        this.sound.playSqueak(true);
        this.shakeStrength = Math.max(this.shakeStrength, 0.14);
        this.hitstopTimer = 0.035;
        this.spawnBurst(r.x, 0.65, r.z, 0xffe066, 10, 2.8);
        this.flashBanner(`BONK! ${r.profile.name} is dizzy — grab them!`);
      }
    }

    // Repair nearby sabotage!
    for (const s of this.sabotages.values()) {
      if (s.active && Math.hypot(s.x - hitX, s.z - hitZ) < 2.5) {
        this.repairSabotage(s);
      }
    }
  }

  private placeTrap(): void {
    const cfg = NIGHT_CONFIGS[this.night - 1];
    if (this.traps.length >= cfg.trapsMax) {
      this.flashBanner(`Max ${cfg.trapsMax} traps active — pick one up with E!`);
      this.emitSnapshot(true);
      return;
    }
    const fx = Math.sin(this.pYaw);
    const fz = Math.cos(this.pYaw);
    const tx = this.px + fx * 1.25;
    const tz = this.pz + fz * 1.25;
    const clear = resolveCircleCollisions(tx, tz, 0.45);
    const rig = createTrapModel();
    rig.group.position.set(clear.x, 0, clear.z);
    rig.group.rotation.y = this.pYaw;
    this.scene.add(rig.group);

    this.traps.push({
      id: `trap-${++this.trapSeq}`,
      x: clear.x,
      z: clear.z,
      rig,
      armed: true,
      caughtRatId: null,
      pulsePhase: Math.random() * 6,
    });
    this.sound.playTrapPlace();
    this.spawnBurst(clear.x, 0.18, clear.z, 0xf7c531, 6, 1.8);
    this.flashBanner(`Cheese Trap set in ${getRoomAt(clear.x, clear.z).label}!`);
    this.emitSnapshot(true);
  }

  private removeTrap(id: string): void {
    const idx = this.traps.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const trap = this.traps[idx];
    this.scene.remove(trap.rig.group);
    (trap.rig.ring.material as THREE.Material).dispose();
    this.traps.splice(idx, 1);
  }

  private repairSabotage(s: SabotageState): void {
    s.active = false;
    s.intensity = 0;
    this.chaos = Math.max(0, this.chaos - 10);
    this.score += 75;
    this.repairsDone++;
    const rig = this.house.sabotageRigs.get(s.id);
    if (rig) {
      rig.messGroup.visible = false;
      rig.alertRing.visible = false;
      rig.beacon.visible = false;
    }
    this.sound.playRepair();
    this.spawnBurst(s.x, 0.35, s.z, 0x9be564, 10, 2.5);
    this.flashBanner(`Cleaned ${s.label}! (-10 Chaos)`);
    this.emitSnapshot(true);
  }

  private captureRat(rat: RatEntity, method: 'net' | 'trap'): void {
    if (rat.state === 'caged') return;
    rat.state = 'caged';
    rat.targetSpotId = null;
    rat.targetTrapId = null;
    rat.tunnelHideTimer = 0;
    rat.cageSlot = this.cagedCount++;

    // Move rat neatly inside the Storage Wire Cage!
    const slotCols = 3;
    const col = rat.cageSlot % slotCols;
    const row = Math.floor(rat.cageSlot / slotCols);
    rat.x = CAGE_POS.x + (col - 1) * 0.48;
    rat.z = CAGE_POS.z + (row - 0.5) * 0.48;
    rat.rig.group.position.set(rat.x, 0.21, rat.z);
    rat.rig.group.visible = true;
    rat.rig.badge.visible = true;
    rat.rig.shadow.visible = false;
    rat.rig.emote.visible = false;

    if (method === 'trap') this.caughtByTrap++;
    else this.caughtByNet++;

    this.score += method === 'trap' ? 350 : 250;
    this.chaos = Math.max(0, this.chaos - 6);
    this.hitstopTimer = 0.055;
    this.shakeStrength = 0.22;
    this.sound.playCatch();
    this.spawnBurst(this.px, 1.0, this.pz, 0xffd166, 16, 4.0);
    this.spawnBurst(rat.x, 0.8, rat.z, 0x7ae582, 12, 3.0);

    const remaining = this.rats.filter((r) => r.state !== 'caged').length;
    if (remaining === 0) {
      // Bonus for low chaos + fast time!
      const bonus = Math.round((100 - this.chaos) * 8);
      this.score += bonus;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
        } catch {
          // ignore
        }
      }
      this.phase = 'victory';
      this.releasePointerLock();
      this.sound.playVictory();
      this.flashBanner(`All rats caged! +${bonus} tidy house bonus!`);
    } else {
      this.flashBanner(`Caught ${rat.profile.name} (${method === 'trap' ? 'Trap' : 'Net'})! ${remaining} left`);
    }
    this.emitSnapshot(true);
  }

  private pickNextRatTarget(rat: RatEntity): void {
    // 50% chance to target a non-sabotaged hotspot, otherwise wander clear room point
    const cleanSpots = [...this.sabotages.values()].filter((s) => !s.active);
    if (cleanSpots.length > 0 && Math.random() < 0.55) {
      const spot = cleanSpots[Math.floor(Math.random() * cleanSpots.length)];
      rat.targetX = spot.x + (Math.random() - 0.5) * 0.6;
      rat.targetZ = spot.z + (Math.random() - 0.5) * 0.6;
      rat.targetSpotId = spot.id;
      rat.state = 'scurry';
      rat.stateTimer = 8;
      return;
    }
    const sp = RAT_SPAWN_POINTS[Math.floor(Math.random() * RAT_SPAWN_POINTS.length)];
    rat.targetX = sp.x + (Math.random() - 0.5) * 1.4;
    rat.targetZ = sp.z + (Math.random() - 0.5) * 1.4;
    rat.targetSpotId = null;
    rat.state = 'scurry';
    rat.stateTimer = 4 + Math.random() * 4;
  }

  private setRatEmote(rat: RatEntity, kind: '' | 'alert' | 'cheese' | 'stun' | 'nibble' | 'heart'): void {
    if (rat.emoteKind === kind) return;
    rat.emoteKind = kind;
    const mat = rat.rig.emote.material as THREE.SpriteMaterial;
    if (!kind) {
      mat.opacity = 0;
      return;
    }
    mat.map = this.emoteTextures[kind];
    mat.opacity = 1;
    mat.needsUpdate = true;
  }

  private updateRats(dt: number): void {
    const cfg = NIGHT_CONFIGS[this.night - 1];
    const speedMult = cfg.speedMult;

    for (const rat of this.rats) {
      rat.animPhase += dt * (rat.state === 'flee' ? 22 : rat.state === 'scurry' || rat.state === 'lured' ? 14 : 5);

      if (rat.state === 'caged') {
        // Cute grumpy bounce inside the Storage cage!
        rat.rig.bodyGroup.position.y = Math.abs(Math.sin(this.worldTime * 3.8 + rat.cageSlot)) * 0.1;
        rat.rig.group.rotation.y += dt * (0.45 * (rat.cageSlot % 2 === 0 ? 1 : -1));
        this.animateRatLimbs(rat, 0.3);
        continue;
      }

      if (this.phase === 'title') {
        // Title screen adorable idle sniffing near the Floor Plan!
        rat.rig.headGroup.rotation.y = Math.sin(this.worldTime * 1.5 + rat.profile.speed) * 0.18;
        rat.rig.headGroup.rotation.x = Math.sin(this.worldTime * 2.3 + rat.profile.speed) * 0.08;
        this.animateRatLimbs(rat, 0.15);
        continue;
      }

      if (rat.tunnelCooldown > 0) rat.tunnelCooldown -= dt;
      if (rat.squeakCooldown > 0) rat.squeakCooldown -= dt;

      // Traveling inside Nest tunnel between Office & Restaurant!
      if (rat.tunnelHideTimer > 0) {
        rat.tunnelHideTimer -= dt;
        rat.rig.group.visible = false;
        if (rat.tunnelHideTimer <= 0 && rat.exitNestId) {
          const exit = NESTS.find((n) => n.id === rat.exitNestId) ?? NESTS[0];
          rat.x = exit.x + Math.sin(exit.facingAngle) * 1.05;
          rat.z = exit.z + Math.cos(exit.facingAngle) * 1.05;
          rat.yaw = exit.facingAngle;
          rat.rig.group.visible = true;
          rat.tunnelCooldown = 6;
          rat.exitNestId = null;
          this.pickNextRatTarget(rat);
          this.spawnBurst(rat.x, 0.3, rat.z, 0xd4c2a2, 6, 1.8);
          this.sound.playSqueak(false);
          this.ratPings.push({ id: `ping-${Math.random()}`, x: rat.x, z: rat.z, ttl: 2.5, label: rat.profile.name });
        }
        continue;
      }

      const distToPlayer = Math.hypot(rat.x - this.px, rat.z - this.pz);

      // Check armed Cheese Traps!
      if (rat.state !== 'trapped') {
        for (const trap of this.traps) {
          if (!trap.armed) continue;
          const dTrap = Math.hypot(rat.x - trap.x, rat.z - trap.z);
          if (dTrap < 0.68) {
            // SNAP!!
            trap.armed = false;
            trap.caughtRatId = rat.profile.id;
            trap.rig.springBar.rotation.x = 1.65;
            trap.rig.cheese.visible = false;
            trap.rig.aromaGroup.visible = false;
            (trap.rig.ring.material as THREE.MeshBasicMaterial).color.setHex(0xe63946);
            (trap.rig.ring.material as THREE.MeshBasicMaterial).opacity = 0.85;

            rat.state = 'trapped';
            rat.targetTrapId = trap.id;
            rat.x = trap.x;
            rat.z = trap.z;
            rat.rig.group.position.set(rat.x, 0.04, rat.z);
            this.setRatEmote(rat, 'alert');
            this.sound.playTrapSnap();
            this.sound.playSqueak(true);
            this.hitstopTimer = 0.05;
            this.shakeStrength = Math.max(this.shakeStrength, 0.16);
            this.spawnBurst(trap.x, 0.4, trap.z, 0xf7c531, 14, 3.6);
            this.flashBanner(`SNAP! ${rat.profile.name} is caught in ${getRoomAt(trap.x, trap.z).label}!`);
            this.emitSnapshot(true);
            break;
          } else if (
            dTrap < 5.6 &&
            rat.state !== 'flee' &&
            rat.state !== 'stunned' &&
            Math.random() < rat.profile.curiosity * 0.12
          ) {
            rat.state = 'lured';
            rat.targetX = trap.x;
            rat.targetZ = trap.z;
            rat.targetTrapId = trap.id;
          }
        }
      }

      if (rat.state === 'trapped') {
        rat.rig.bodyGroup.position.y = Math.abs(Math.sin(this.worldTime * 14)) * 0.09;
        rat.rig.headGroup.rotation.y = Math.sin(this.worldTime * 12) * 0.25;
        this.setRatEmote(rat, 'alert');
        continue;
      }

      if (rat.state === 'stunned') {
        rat.stateTimer -= dt;
        rat.rig.bodyGroup.rotation.z = Math.sin(this.worldTime * 10) * 0.24;
        rat.rig.headGroup.rotation.y = Math.sin(this.worldTime * 8) * 0.35;
        this.setRatEmote(rat, 'stun');
        if (rat.stateTimer <= 0) {
          rat.rig.bodyGroup.rotation.z = 0;
          rat.state = 'flee';
          rat.stateTimer = 2.6;
        }
        continue;
      }

      // Flee trigger when man gets close!
      if (distToPlayer < 4.4 && rat.state !== 'flee') {
        rat.state = 'flee';
        rat.stateTimer = 2.6;
        rat.targetSpotId = null;
        if (rat.squeakCooldown <= 0) {
          this.sound.playSqueak(true);
          rat.squeakCooldown = 2.6;
          this.ratPings.push({ id: `sq-${Math.random()}`, x: rat.x, z: rat.z, ttl: 2.0, label: rat.profile.name });
        }
      }

      let moveSpeed = rat.profile.speed * speedMult;
      if (rat.state === 'flee') {
        this.setRatEmote(rat, 'alert');
        moveSpeed *= 1.38;
        rat.stateTimer -= dt;

        // If close to a Nest arch & tunnel off cooldown, dash into it!
        if (rat.tunnelCooldown <= 0) {
          const nearNest = NESTS.find((n) => Math.hypot(n.x - rat.x, n.z - rat.z) < 1.35);
          if (nearNest) {
            const otherNest = NESTS.find((n) => n.id !== nearNest.id) ?? NESTS[0];
            rat.tunnelHideTimer = 1.6;
            rat.exitNestId = otherNest.id;
            this.spawnBurst(nearNest.x, 0.35, nearNest.z, 0xd4c2a2, 7, 2.0);
            this.sound.playSqueak(true);
            continue;
          }
          // Aim toward nearest nest if reasonably close
          let closestNest = NESTS[0];
          let bestDist = Infinity;
          for (const n of NESTS) {
            const d = Math.hypot(n.x - rat.x, n.z - rat.z);
            if (d < bestDist) {
              bestDist = d;
              closestNest = n;
            }
          }
          if (bestDist < 8.5) {
            rat.targetX = closestNest.x;
            rat.targetZ = closestNest.z;
          } else {
            // Run away directly from player
            const ax = rat.x - this.px;
            const az = rat.z - this.pz;
            const al = Math.hypot(ax, az) || 1;
            rat.targetX = rat.x + (ax / al) * 5;
            rat.targetZ = rat.z + (az / al) * 5;
          }
        } else {
          const ax = rat.x - this.px;
          const az = rat.z - this.pz;
          const al = Math.hypot(ax, az) || 1;
          rat.targetX = rat.x + (ax / al) * 4;
          rat.targetZ = rat.z + (az / al) * 4;
        }
        if (rat.stateTimer <= 0 && distToPlayer > 5.5) {
          this.pickNextRatTarget(rat);
        }
      } else if (rat.state === 'lured') {
        this.setRatEmote(rat, 'cheese');
        moveSpeed *= 0.85;
        const trap = this.traps.find((t) => t.id === rat.targetTrapId && t.armed);
        if (!trap) {
          this.pickNextRatTarget(rat);
        } else {
          rat.targetX = trap.x;
          rat.targetZ = trap.z;
        }
      } else if (rat.state === 'nibble') {
        this.setRatEmote(rat, 'nibble');
        rat.stateTimer -= dt;
        moveSpeed = 0;
        rat.rig.headGroup.rotation.x = Math.sin(this.worldTime * 18) * 0.16;
        if (Math.random() < dt * 2.5) {
          this.spawnBurst(rat.x, 0.25, rat.z, 0xf2be42, 1, 1.2);
        }
        if (rat.stateTimer <= 0) {
          if (rat.targetSpotId) {
            const spot = this.sabotages.get(rat.targetSpotId);
            if (spot && !spot.active) {
              spot.active = true;
              spot.intensity = 1;
              const sr = this.house.sabotageRigs.get(spot.id);
              if (sr) {
                sr.messGroup.visible = true;
                sr.alertRing.visible = true;
                sr.beacon.visible = true;
              }
              this.chaos = Math.min(100, this.chaos + 8);
              this.sound.playSqueak(false);
              this.flashBanner(`${rat.profile.name} sabotaged ${spot.label}!`);
              this.ratPings.push({ id: `sab-${Math.random()}`, x: spot.x, z: spot.z, ttl: 3.5, label: spot.label });
            }
          }
          this.pickNextRatTarget(rat);
        }
      } else {
        this.setRatEmote(rat, '');
        rat.stateTimer -= dt;
        const dGoal = Math.hypot(rat.targetX - rat.x, rat.targetZ - rat.z);
        if (dGoal < 0.7) {
          if (rat.targetSpotId) {
            const spot = this.sabotages.get(rat.targetSpotId);
            if (spot && !spot.active) {
              rat.state = 'nibble';
              rat.stateTimer = 2.6;
              moveSpeed = 0;
            } else {
              this.pickNextRatTarget(rat);
            }
          } else {
            this.pickNextRatTarget(rat);
          }
        } else if (rat.stateTimer <= 0) {
          this.pickNextRatTarget(rat);
        }
      }

      if (moveSpeed > 0.01) {
        const dx = rat.targetX - rat.x;
        const dz = rat.targetZ - rat.z;
        const len = Math.hypot(dx, dz) || 1;
        const desiredYaw = Math.atan2(dx / len, dz / len);
        let diff = desiredYaw - rat.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rat.yaw += diff * Math.min(1, dt * 8);

        const nextX = rat.x + Math.sin(rat.yaw) * moveSpeed * dt;
        const nextZ = rat.z + Math.cos(rat.yaw) * moveSpeed * dt;
        const res = resolveCircleCollisions(nextX, nextZ, 0.34);
        rat.x = res.x;
        // Keep rats inside the house past the open Entrance double doors
        rat.z = Math.max(-9.3, res.z);
        if (res.hit && rat.state !== 'lured') {
          // Bounce heading smoothly if scraping wall/table
          rat.yaw += (Math.random() > 0.5 ? 1 : -1) * 1.1;
          if (rat.state === 'scurry') {
            rat.stateTimer -= 1.2;
          }
        }
        rat.rig.bodyGroup.rotation.z = 0;
        rat.rig.bodyGroup.position.y = Math.abs(Math.sin(rat.animPhase)) * 0.055;
        this.animateRatLimbs(rat, 1.0);
      } else {
        rat.rig.bodyGroup.position.y = THREE.MathUtils.damp(rat.rig.bodyGroup.position.y, 0, 10, dt);
        this.animateRatLimbs(rat, 0.15);
      }

      rat.rig.group.position.set(rat.x, 0, rat.z);
      rat.rig.group.rotation.y = rat.yaw;
    }
  }

  private animateRatLimbs(rat: RatEntity, amount: number): void {
    const p = rat.animPhase;
    rat.rig.feet[0].position.z = 0.14 + Math.sin(p) * 0.08 * amount;
    rat.rig.feet[1].position.z = 0.14 - Math.sin(p) * 0.08 * amount;
    rat.rig.feet[2].position.z = -0.22 - Math.sin(p) * 0.08 * amount;
    rat.rig.feet[3].position.z = -0.22 + Math.sin(p) * 0.08 * amount;

    for (let i = 0; i < rat.rig.tailSegments.length; i++) {
      const seg = rat.rig.tailSegments[i];
      const sway = Math.sin(p * 0.65 - i * 0.65) * 0.06 * (i + 1) * Math.max(0.4, amount);
      seg.position.x = sway;
      seg.rotation.y = Math.cos(p * 0.65 - i * 0.65) * 0.16;
    }
  }

  private updatePlayer(dt: number): void {
    if (this.phase !== 'playing') return;

    // Optional keyboard camera yaw turning via Q / E or Z / X
    const turnSpeed = 2.4;
    if (this.heldKeys.has('KeyQ') || this.heldKeys.has('KeyZ')) this.camYaw += turnSpeed * dt;
    if (this.heldKeys.has('KeyX')) this.camYaw -= turnSpeed * dt;

    let fwd = 0;
    let strafe = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) fwd += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) fwd -= 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) strafe += 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) strafe -= 1;

    const moving = fwd !== 0 || strafe !== 0;
    const sprinting = moving && (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) && this.stamina > 6;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 24 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 18 * dt);
    }

    if (moving) {
      const mag = Math.hypot(fwd, strafe) || 1;
      fwd /= mag;
      strafe /= mag;
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      // Forward vector matches camera facing (-sinY, -cosY) OR (+sinY, +cosY) -> let's orient consistently!
      const moveX = -sinY * fwd + -cosY * strafe;
      const moveZ = -cosY * fwd + sinY * strafe;
      const speed = sprinting ? 8.1 : 5.4;

      const resolved = resolveCircleCollisions(this.px + moveX * speed * dt, this.pz + moveZ * speed * dt, 0.45);
      this.px = resolved.x;
      this.pz = resolved.z;

      const desiredYaw = Math.atan2(moveX, moveZ);
      let diff = desiredYaw - this.pYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pYaw += diff * Math.min(1, dt * 14);

      this.pWalkCycle += dt * (sprinting ? 14 : 9.5);
      this.stepAccum += dt * (sprinting ? 1.5 : 1);
      if (this.stepAccum > 0.36) {
        this.stepAccum = 0;
        const room = getRoomAt(this.px, this.pz);
        this.sound.playFootstep(room.floorType, sprinting);
        // Kick up wet/dry mud droplets matching the ground noise when walking in the yard!
        if (this.pz < -10.5) {
          const m = sampleMudField(this.px, this.pz);
          const col = (m.r << 16) | (m.g << 8) | m.b;
          const gy = groundHeightAt(this.px, this.pz);
          this.spawnBurst(this.px, gy + 0.14, this.pz, col, m.wetness > 0.5 ? 5 : 3, sprinting ? 2.4 : 1.5);
        }
      }
    } else {
      if (this.cameraMode === 'first') {
        this.pYaw = this.camYaw + Math.PI;
      }
    }

    if (this.netCooldown > 0) this.netCooldown = Math.max(0, this.netCooldown - dt);
    if (this.broomCooldown > 0) this.broomCooldown = Math.max(0, this.broomCooldown - dt);
    if (this.netSwingTimer > 0) this.netSwingTimer = Math.max(0, this.netSwingTimer - dt);
    if (this.broomSwingTimer > 0) this.broomSwingTimer = Math.max(0, this.broomSwingTimer - dt);

    // Animate player legs, bounce & tool swings!
    const walkAmp = moving ? (sprinting ? 0.65 : 0.45) : 0;
    this.playerRig.leftLeg.rotation.x = Math.sin(this.pWalkCycle) * walkAmp;
    this.playerRig.rightLeg.rotation.x = -Math.sin(this.pWalkCycle) * walkAmp;
    this.playerRig.leftArm.rotation.x = -Math.sin(this.pWalkCycle) * walkAmp * 0.65;
    this.playerRig.bodyGroup.position.y = moving ? Math.abs(Math.sin(this.pWalkCycle)) * 0.08 : Math.sin(this.worldTime * 2.5) * 0.015;

    if (this.netSwingTimer > 0) {
      const t = 1 - this.netSwingTimer / 0.36;
      const swing = Math.sin(t * Math.PI);
      this.playerRig.rightArm.rotation.x = -0.3 - swing * 1.45;
      this.playerRig.bodyGroup.scale.set(1 + swing * 0.08, 1 - swing * 0.08, 1 + swing * 0.12);
    } else if (this.broomSwingTimer > 0) {
      const t = 1 - this.broomSwingTimer / 0.38;
      const sweep = Math.sin(t * Math.PI * 1.5);
      this.playerRig.rightArm.rotation.x = -0.8;
      this.playerRig.rightArm.rotation.z = sweep * 0.7;
      this.playerRig.bodyGroup.scale.set(1, 1, 1);
    } else {
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, -0.25, 10, dt);
      this.playerRig.rightArm.rotation.z = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.z, 0, 10, dt);
      this.playerRig.bodyGroup.scale.lerp(_v1.set(1, 1, 1), Math.min(1, dt * 12));
    }

    const pyGround = this.pz < -10.2 ? groundHeightAt(this.px, this.pz) + 0.04 : 0;
    this.playerRig.root.position.set(this.px, pyGround, this.pz);
    this.playerRig.root.rotation.y = this.pYaw;

    // Contextual hint prompt!
    let nextHint = '';
    for (const t of this.traps) {
      if (!t.armed && t.caughtRatId && Math.hypot(t.x - this.px, t.z - this.pz) < 2.4) {
        const rat = this.rats.find((r) => r.profile.id === t.caughtRatId);
        nextHint = `Press E to cage ${rat?.profile.name ?? 'rat'}!`;
        break;
      }
    }
    if (!nextHint) {
      for (const r of this.rats) {
        if (r.state === 'stunned' && Math.hypot(r.x - this.px, r.z - this.pz) < 2.3) {
          nextHint = `Press E or LMB to catch dizzy ${r.profile.name}!`;
          break;
        }
      }
    }
    if (!nextHint) {
      for (const s of this.sabotages.values()) {
        if (s.active && Math.hypot(s.x - this.px, s.z - this.pz) < 2.5) {
          nextHint = `Press E or Broom (RMB) to clean ${s.label}`;
          break;
        }
      }
    }
    this.hint = nextHint;
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Gentle living diorama pan + interactive mouse drag orbit over Lisa, Tom & the Floor Plan
      const sway = Math.sin(this.worldTime * 0.25) * 0.45;
      const baseAngle = 0.28 + this.titleYawOffset + Math.cos(this.worldTime * 0.18) * 0.05;
      const radius = 4.2;
      _camDesired.set(
        FLOOR_PLAN_POSTER.x + Math.cos(baseAngle) * radius,
        THREE.MathUtils.clamp(1.22 + this.titlePitchOffset + Math.sin(this.worldTime * 0.32) * 0.05, 0.72, 2.35),
        FLOOR_PLAN_POSTER.z + Math.sin(baseAngle) * radius + sway * 0.4,
      );
      _camLook.set(FLOOR_PLAN_POSTER.x + 0.15, 1.0, FLOOR_PLAN_POSTER.z + 0.35 + sway * 0.12);
      this.activeCamPos.lerp(_camDesired, 1 - Math.exp(-5.0 * dt));
      this.activeCamLook.lerp(_camLook, 1 - Math.exp(-5.0 * dt));
      this.camera.position.copy(this.activeCamPos);
      this.camera.lookAt(this.activeCamLook);
      return;
    }

    const shakeX = this.shakeStrength > 0.005 ? (Math.random() - 0.5) * this.shakeStrength : 0;
    const shakeY = this.shakeStrength > 0.005 ? (Math.random() - 0.5) * this.shakeStrength : 0;
    this.shakeStrength = Math.max(0, this.shakeStrength - dt * 1.4);

    const pyGround = this.pz < -10.2 ? groundHeightAt(this.px, this.pz) + 0.04 : 0;

    if (this.cameraMode === 'first') {
      _camDesired.set(this.px, pyGround + 1.72, this.pz);
      _camLook.set(
        this.px - Math.sin(this.camYaw) * 6,
        pyGround + 1.72 - Math.sin(this.camPitch) * 6,
        this.pz - Math.cos(this.camYaw) * 6,
      );
      this.activeCamPos.copy(_camDesired);
      this.activeCamLook.copy(_camLook);
    } else if (this.cameraMode === 'orbit') {
      const dist = this.camZoomDist;
      const horiz = Math.cos(this.camPitch) * dist;
      const vert = pyGround + Math.sin(this.camPitch) * dist + 1.6;
      const idealX = this.px + Math.sin(this.camYaw) * horiz;
      const idealZ = this.pz + Math.cos(this.camYaw) * horiz;
      const camGroundFloor = idealZ < -10.2 ? groundHeightAt(idealX, idealZ) + 0.9 : 1.1;
      _camDesired.set(idealX, Math.max(camGroundFloor, vert), idealZ);
      _camLook.set(this.px, pyGround + 1.0, this.pz);

      const damp = 1 - Math.exp(-12 * dt);
      this.activeCamPos.lerp(_camDesired, damp);
      this.activeCamLook.lerp(_camLook, damp);
    } else {
      const dist = this.camZoomDist;
      const horiz = Math.cos(this.camPitch) * dist;
      const vert = pyGround + Math.max(1.25, Math.sin(this.camPitch) * dist + 1.85);
      let idealX = this.px + Math.sin(this.camYaw) * horiz;
      let idealZ = this.pz + Math.cos(this.camYaw) * horiz;
      // Allow camera outside in the muddy yard while staying inside house/fence bounds
      const inYard = this.pz < -9.2;
      idealX = Math.max(inYard ? 2.6 : -13.3, Math.min(inYard ? 16.6 : 13.3, idealX));
      idealZ = Math.max(inYard ? -20.6 : -12.6, Math.min(11.3, idealZ));
      const camGroundFloor = idealZ < -10.2 ? groundHeightAt(idealX, idealZ) + 0.85 : 0.9;
      _camDesired.set(idealX, Math.max(camGroundFloor, vert), idealZ);
      _camLook.set(this.px, pyGround + 1.25, this.pz);

      const damp = 1 - Math.exp(-12 * dt);
      this.activeCamPos.lerp(_camDesired, damp);
      this.activeCamLook.lerp(_camLook, damp);
    }

    this.camera.position.set(this.activeCamPos.x + shakeX, this.activeCamPos.y + shakeY, this.activeCamPos.z);
    this.camera.lookAt(this.activeCamLook);
  }

  private updateWorldProps(dt: number): void {
    // Flickering hearth fireplace flames & warm point light
    this.house.fireMeshes.forEach((f, i) => {
      const s = 0.86 + Math.sin(this.worldTime * (9.5 + i * 3.1) + i) * 0.18;
      f.scale.set(1, s, 1);
    });
    this.house.fireLight.intensity = 18.5 + Math.sin(this.worldTime * 11.4) * 3.0 + Math.cos(this.worldTime * 6.8) * 1.8;

    // Gentle organic flicker on dining table candles & brass porch lantern (brings floor/puddle reflections alive!)
    const candles = this.house.candleLights;
    for (let i = 0; i < candles.length; i++) {
      candles[i].intensity = 3.4 + Math.sin(this.worldTime * 8.2 + i * 2.1) * 0.45 + Math.cos(this.worldTime * 13.5 + i) * 0.25;
    }
    this.house.porchLanternLight.intensity = 17.5 + Math.sin(this.worldTime * 3.2) * 1.1;

    // Wall clock hands
    this.house.clockMinuteHand.rotation.z = -this.worldTime * 0.12;
    this.house.clockHourHand.rotation.z = -this.worldTime * 0.01;

    // Animated planar puddle water ripples in the Muddy Yard
    this.house.puddleTimeUniform.value = this.worldTime;

    // Animate diagonal night rain only when near the courtyard entrance/yard
    if (this.camera.position.z < 1.5 && this.camera.position.x > -1.0) {
      const rainPos = this.house.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const arr = rainPos.array as Float32Array;
      const fall = dt * 11.5;
      for (let i = 0; i < arr.length; i += 6) {
        let y0 = arr[i + 1] - fall;
        let y1 = arr[i + 4] - fall;
        if (y1 < -0.25) {
          const dropLen = y0 - y1;
          y0 = 8.8 + ((i / 6) % 7) * 0.28;
          y1 = y0 - dropLen;
        }
        arr[i + 1] = y0;
        arr[i + 4] = y1;
      }
      rainPos.needsUpdate = true;
    }

    // Gentle floating interior dust motes & outdoor yard fireflies
    this.house.ambientDust.position.y = Math.sin(this.worldTime * 0.45) * 0.14;
    this.house.ambientDust.position.x = Math.cos(this.worldTime * 0.25) * 0.18;

    // Rising kitchen copper pot steam wisps
    const steam = this.house.steamPuffs;
    for (let i = 0; i < steam.length; i++) {
      const phase = (this.worldTime * 0.55 + i / steam.length) % 1;
      steam[i].position.set(
        -2.2 + Math.sin(phase * 4.5 + i) * 0.12,
        1.32 + phase * 1.45,
        -8.85 + Math.cos(phase * 3.5 + i) * 0.08,
      );
      steam[i].scale.setScalar(0.28 + phase * 0.46);
    }

    // Floating cheese aroma wisps on armed traps
    for (const t of this.traps) {
      t.pulsePhase += dt * 3;
      if (t.armed) {
        t.rig.aromaGroup.position.y = Math.sin(t.pulsePhase) * 0.08;
        t.rig.aromaGroup.rotation.y += dt * 1.4;
      }
      t.rig.ring.scale.setScalar(1 + Math.sin(t.pulsePhase * 1.4) * 0.07);
    }

    // Sabotage beacons
    for (const s of this.sabotages.values()) {
      if (!s.active) continue;
      const rig = this.house.sabotageRigs.get(s.id);
      if (rig) {
        rig.beacon.position.y = 1.65 + Math.sin(this.worldTime * 4) * 0.16;
        rig.beacon.rotation.y += dt * 2.2;
      }
    }

    // Update particle pool
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        this.particlePool.push(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const fade = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale0 * fade);
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 4;
    }

    // Age rat map pings
    for (let i = this.ratPings.length - 1; i >= 0; i--) {
      this.ratPings[i].ttl -= dt;
      if (this.ratPings[i].ttl <= 0) this.ratPings.splice(i, 1);
    }
  }

  private loop = (): void => {
    if (this.disposed) return;

    // Skip rendering while browser tab is hidden to conserve GPU/battery
    if (document.hidden) {
      this.lastTime = performance.now();
      this.frameId = window.setTimeout(this.loop, 250);
      return;
    }

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Smooth adaptive pixel ratio scaling (no UI clutter, keeps 60 FPS across weak & strong GPUs)
    if (!this.isSoftwareGl && this.phase === 'playing') {
      this.fpsAccumTime += Math.min(rawDt, 0.25);
      this.fpsFrameCount++;
      if (this.dprCooldown > 0) this.dprCooldown -= dt;
      if (this.fpsAccumTime >= 1.2 && this.dprCooldown <= 0) {
        const avgFps = this.fpsFrameCount / this.fpsAccumTime;
        this.fpsAccumTime = 0;
        this.fpsFrameCount = 0;
        let nextDpr = this.currentDpr;
        if (avgFps < 42 && this.currentDpr > 0.85) {
          nextDpr = Math.max(0.85, this.currentDpr - 0.15);
        } else if (avgFps > 56 && this.currentDpr < this.maxDpr) {
          nextDpr = Math.min(this.maxDpr, this.currentDpr + 0.15);
        }
        if (Math.abs(nextDpr - this.currentDpr) > 0.01) {
          this.currentDpr = nextDpr;
          this.renderer.setPixelRatio(this.currentDpr);
          this.dprCooldown = 2.0;
        }
      }
    }

    if (this.phase === 'paused') {
      if (this.needsPausedRender) {
        this.needsPausedRender = false;
        this.renderer.shadowMap.needsUpdate = !this.isSoftwareGl;
        this.renderer.render(this.scene, this.camera);
      }
      this.frameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.worldTime += dt;
      if (this.eventBannerTimer > 0) {
        this.eventBannerTimer -= dt;
        if (this.eventBannerTimer <= 0) this.eventBanner = '';
      }

      if (this.phase === 'playing') {
        this.elapsedSec += dt;
        this.updatePlayer(dt);

        // Passive House Chaos rises while sabotaged spots remain uncleaned!
        let activeSab = 0;
        for (const s of this.sabotages.values()) if (s.active) activeSab++;
        if (activeSab > 0) {
          const cfg = NIGHT_CONFIGS[this.night - 1];
          this.chaos = Math.min(100, this.chaos + activeSab * 1.45 * cfg.chaosRate * dt);
          if (this.chaos >= 100) {
            this.phase = 'gameover';
            this.releasePointerLock();
            this.sound.playGameOver();
            this.emitSnapshot(true);
          }
        }
      }

      this.updateRats(dt);
      this.updateWorldProps(dt);
    }

    this.updateCamera(dt);
    // Toggle distant planar reflectors off so they never draw stale textures or waste passes
    for (let i = 0; i < this.house.reflectors.length; i++) {
      const ref = this.house.reflectors[i];
      ref.reflector.visible = this.camera.position.distanceToSquared(ref.anchor) <= ref.maxDistance * ref.maxDistance;
    }
    // Bake shadow maps strictly once per frame (never re-rendered inside planar Reflector passes!)
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.09) {
      this.snapshotAccum = 0;
      this.emitSnapshot(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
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

  private emitSnapshot(_force: boolean): void {
    const cfg = NIGHT_CONFIGS[this.night - 1];
    const markers: MapMarker[] = [];
    for (const t of this.traps) {
      markers.push({
        id: t.id,
        x: t.x,
        z: t.z,
        kind: t.armed ? 'trap-armed' : 'trap-sprung',
      });
    }
    let sabotagedCount = 0;
    for (const s of this.sabotages.values()) {
      if (s.active) {
        sabotagedCount++;
        markers.push({ id: s.id, x: s.x, z: s.z, kind: 'sabotage', label: s.label });
      }
    }
    for (const p of this.ratPings) {
      markers.push({ id: p.id, x: p.x, z: p.z, kind: 'rat-ping', label: p.label, ttl: p.ttl });
    }

    const cagedNames: string[] = [];
    let activeRatsCount = 0;
    for (let i = 0; i < this.rats.length; i++) {
      const r = this.rats[i];
      if (r.state === 'caged') cagedNames.push(r.profile.name);
      else activeRatsCount++;
    }

    this.onSnapshot({
      phase: this.phase,
      night: this.night,
      nightTitle: cfg.title,
      caught: cagedNames.length,
      totalRats: this.phase === 'title' ? cfg.ratCount : this.rats.length,
      chaos: Math.round(this.chaos),
      stamina: Math.round(this.stamina),
      elapsedSec: Math.floor(this.elapsedSec),
      score: this.score,
      bestScore: this.bestScore,
      activeTool: this.activeTool,
      trapsAvailable: Math.max(0, cfg.trapsMax - this.traps.length),
      trapsMax: cfg.trapsMax,
      netCooldown: Math.min(1, this.netCooldown / 0.56),
      broomCooldown: Math.min(1, this.broomCooldown / 0.65),
      cameraMode: this.cameraMode,
      muted: this.sound.isMuted(),
      currentRoom: getRoomAt(this.px, this.pz).label,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.camYaw,
      hint: this.hint,
      eventBanner: this.eventBanner,
      markers,
      sabotagedCount,
      cagedNames,
      activeRatsCount,
      caughtByNet: this.caughtByNet,
      caughtByTrap: this.caughtByTrap,
      repairsDone: this.repairsDone,
      pointerLocked: this.pointerLocked,
      showFloorPlan: this.showFloorPlan,
    });
  }

  private releasePointerLock(): void {
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch {
      // ignore
    }
  }

  private bindEvents(): void {
    this.boundResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      this.currentDpr = Math.min(this.currentDpr, this.maxDpr);
      this.renderer.setPixelRatio(this.currentDpr);
      this.renderer.setSize(w, h);
      this.needsPausedRender = true;
    };

    this.boundVisibilityChange = () => {
      if (!document.hidden) {
        this.lastTime = performance.now();
        this.needsPausedRender = true;
      }
    };

    this.boundKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        this.startGame(this.night);
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.showFloorPlan) {
          this.showFloorPlan = false;
          this.emitSnapshot(true);
        } else {
          this.togglePause();
        }
        return;
      }
      if (e.code === 'Tab' && this.phase === 'playing') {
        this.toggleFloorPlan();
        return;
      }
      if (this.phase !== 'playing') return;

      this.heldKeys.add(e.code);
      if (e.repeat) return;

      if (e.code === 'Digit1') this.selectTool('net');
      else if (e.code === 'Digit2') this.selectTool('trap');
      else if (e.code === 'Digit3') this.selectTool('broom');
      else if (e.code === 'Space') this.triggerPrimaryAction();
      else if (e.code === 'KeyE') this.triggerInteract();
      else if (e.code === 'KeyF') this.swingBroom();
      else if (e.code === 'KeyV') this.toggleCameraMode();
      else if (e.code === 'KeyL') this.togglePointerLock();
      else if (e.code === 'KeyR') {
        this.camPitch = this.cameraMode === 'orbit' ? 0.62 : 0.3;
        this.camZoomDist = this.cameraMode === 'orbit' ? 8.2 : 5.4;
        this.flashBanner('Camera View Reset');
        this.emitSnapshot(true);
      }
      else if (e.code === 'KeyM') this.toggleMute();
    };

    this.boundKeyUp = (e: KeyboardEvent) => {
      this.heldKeys.delete(e.code);
    };

    this.boundBlur = () => {
      this.heldKeys.clear();
      this.dragging = false;
      this.updateCanvasCursor();
    };

    this.boundPointerDown = (e: PointerEvent) => {
      if (this.phase !== 'playing' && this.phase !== 'title') return;
      if (this.phase === 'playing' && e.button === 0 && this.pointerLocked) {
        this.sound.unlock();
        this.triggerPrimaryAction();
        return;
      }
      if (this.phase === 'playing' && e.button === 2 && this.pointerLocked) {
        this.sound.unlock();
        this.swingBroom();
        return;
      }
      this.dragging = true;
      this.dragButton = e.button;
      this.dragMoved = 0;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.updateCanvasCursor();
    };

    this.boundPointerMove = (e: PointerEvent) => {
      const sens = 0.0052;
      if (this.phase === 'title' && this.dragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.titleYawOffset = THREE.MathUtils.clamp(this.titleYawOffset - dx * sens * 0.85, -0.75, 0.75);
        this.titlePitchOffset = THREE.MathUtils.clamp(this.titlePitchOffset + dy * sens * 0.55, -0.45, 0.9);
        return;
      }
      if (this.phase !== 'playing') return;

      const minPitch = this.cameraMode === 'first' ? -0.65 : this.cameraMode === 'orbit' ? 0.16 : 0.02;
      const maxPitch = this.cameraMode === 'first' ? 1.12 : this.cameraMode === 'orbit' ? 1.32 : 1.18;

      if (this.pointerLocked) {
        this.camYaw -= e.movementX * sens;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * sens * 0.85, minPitch, maxPitch);
      } else if (this.dragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.dragMoved += Math.abs(dx) + Math.abs(dy);
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.camYaw -= dx * sens;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * 0.85, minPitch, maxPitch);
      }
    };

    this.boundPointerUp = () => {
      if (this.dragging && this.dragMoved < 8 && this.phase === 'playing' && !this.pointerLocked) {
        if (this.dragButton === 2) {
          this.sound.unlock();
          this.swingBroom();
        } else if (this.dragButton === 0) {
          this.triggerPrimaryAction();
        }
      }
      this.dragging = false;
      this.updateCanvasCursor();
    };

    this.boundContextMenu = (e: MouseEvent) => {
      if (this.phase === 'playing') e.preventDefault();
    };

    this.boundDblClick = () => {
      if (this.phase === 'playing') {
        this.togglePointerLock();
      }
    };

    this.boundWheel = (e: WheelEvent) => {
      const minDist = this.cameraMode === 'orbit' ? 4.2 : 2.6;
      const maxDist = this.cameraMode === 'orbit' ? 15.0 : 9.6;
      this.camZoomDist = THREE.MathUtils.clamp(this.camZoomDist + e.deltaY * 0.005, minDist, maxDist);
    };

    this.boundPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.updateCanvasCursor();
      this.emitSnapshot(true);
    };

    this.boundPointerLockError = () => {
      this.pointerLocked = false;
      this.updateCanvasCursor();
      this.flashBanner('Hold & drag mouse anywhere to rotate camera');
      this.emitSnapshot(true);
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    canvas.addEventListener('contextmenu', this.boundContextMenu);
    canvas.addEventListener('dblclick', this.boundDblClick);
    canvas.addEventListener('wheel', this.boundWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    document.addEventListener('pointerlockerror', this.boundPointerLockError);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
    this.updateCanvasCursor();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    canvas.removeEventListener('contextmenu', this.boundContextMenu);
    canvas.removeEventListener('dblclick', this.boundDblClick);
    canvas.removeEventListener('wheel', this.boundWheel);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    document.removeEventListener('pointerlockerror', this.boundPointerLockError);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);

    this.house.reflectors.forEach((r) => r.reflector.dispose());
    this.house.disposables.geometries.forEach((g) => g.dispose());
    this.house.disposables.materials.forEach((m) => m.dispose());
    this.house.disposables.textures.forEach((t) => t.dispose());
    this.particleGeo.dispose();
    this.particlePool.forEach((p) => (p.material as THREE.Material).dispose());
    this.particles.forEach((p) => (p.mesh.material as THREE.Material).dispose());
    this.shadowTex.dispose();
    this.furTex.bumpMap.dispose();
    this.furTex.roughnessMap.dispose();
    this.clothTex.map.dispose();
    this.clothTex.normalMap.dispose();
    this.propWoodTex.map.dispose();
    this.propWoodTex.normalMap.dispose();
    this.propWoodTex.roughnessMap.dispose();
    Object.values(this.emoteTextures).forEach((t) => t.dispose());
    if (this.scene.environment) this.scene.environment.dispose();
    this.renderer.dispose();
  }
}
