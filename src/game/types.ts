export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type ToolId = 'net' | 'trap' | 'broom';

export type CameraMode = 'third' | 'first' | 'orbit';

export type RoomId =
  | 'office'
  | 'kitchen'
  | 'hearth'
  | 'restaurant'
  | 'bar'
  | 'entrance'
  | 'storage'
  | 'toilet';

export type RatState =
  | 'scurry'
  | 'idle'
  | 'nibble'
  | 'lured'
  | 'flee'
  | 'stunned'
  | 'trapped'
  | 'caged';

export interface RoomDef {
  id: RoomId;
  label: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  floorType: 'wood' | 'tile' | 'stone';
  floorColor: number;
}

export interface AABB {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height?: number;
  blocksPlayer?: boolean;
  blocksRat?: boolean;
  label?: string;
}

export interface RatProfile {
  id: string;
  name: string;
  furColor: number;
  bellyColor: number;
  earColor: number;
  speed: number;
  curiosity: number; // likelihood to be lured by cheese traps
  accessory: 'none' | 'fedora' | 'chef' | 'bandana' | 'bowtie' | 'glasses';
}

export interface NestDef {
  id: string;
  room: RoomId;
  x: number;
  z: number;
  facingAngle: number; // radians, direction facing into room
  signText: string;
}

export interface SabotageSpotDef {
  id: string;
  room: RoomId;
  x: number;
  z: number;
  label: string;
  kind: 'cheese' | 'wires' | 'bread' | 'bottles' | 'toilet' | 'papers';
}

export interface MapMarker {
  id: string;
  x: number;
  z: number;
  kind: 'trap-armed' | 'trap-sprung' | 'sabotage' | 'rat-ping';
  label?: string;
  ttl?: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  night: number;
  nightTitle: string;
  caught: number;
  totalRats: number;
  chaos: number; // 0 to 100
  stamina: number; // 0 to 100
  elapsedSec: number;
  score: number;
  bestScore: number;
  activeTool: ToolId;
  trapsAvailable: number;
  trapsMax: number;
  netCooldown: number; // 0 to 1
  broomCooldown: number; // 0 to 1
  cameraMode: CameraMode;
  muted: boolean;
  currentRoom: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  hint: string;
  eventBanner: string;
  markers: MapMarker[];
  sabotagedCount: number;
  cagedNames: string[];
  activeRatsCount: number;
  caughtByNet: number;
  caughtByTrap: number;
  repairsDone: number;
  pointerLocked: boolean;
  showFloorPlan: boolean;
}

export interface NightConfig {
  night: number;
  title: string;
  ratCount: number;
  speedMult: number;
  chaosRate: number;
  trapsMax: number;
}

export const NIGHT_CONFIGS: NightConfig[] = [
  {
    night: 1,
    title: 'Midnight Snacks',
    ratCount: 4,
    speedMult: 0.92,
    chaosRate: 0.65,
    trapsMax: 3,
  },
  {
    night: 2,
    title: 'Dinner Rush',
    ratCount: 6,
    speedMult: 1.08,
    chaosRate: 0.9,
    trapsMax: 3,
  },
  {
    night: 3,
    title: 'Grand Infestation',
    ratCount: 8,
    speedMult: 1.24,
    chaosRate: 1.15,
    trapsMax: 4,
  },
];
