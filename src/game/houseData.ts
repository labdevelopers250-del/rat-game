import { AABB, NestDef, RatProfile, RoomDef, RoomId, SabotageSpotDef } from './types';

export const WALL_HEIGHT = 4.2;
export const WALL_THICKNESS = 0.45;

// House rooms matching the attached Floor Plan reference:
// Office (West), Kitchen (Center), Hearth (North-Center-East),
// Bar (Center-East), Entrance (North-East), Restaurant (East),
// Storage (South-Center, with Cage), Toilet (South-East).
export const ROOMS: RoomDef[] = [
  { id: 'office', label: 'Office', x1: -14, z1: -5, x2: -6, z2: 4, floorType: 'wood', floorColor: 0x9b6d43 },
  { id: 'kitchen', label: 'Kitchen', x1: -6, z1: -10, x2: 1, z2: 5, floorType: 'wood', floorColor: 0xa47448 },
  { id: 'hearth', label: 'Hearth', x1: 1, z1: -10, x2: 6, z2: -4, floorType: 'wood', floorColor: 0x8f623b },
  { id: 'bar', label: 'Bar', x1: 1, z1: -4, x2: 6, z2: 5, floorType: 'wood', floorColor: 0x96683e },
  { id: 'entrance', label: 'Entrance', x1: 6, z1: -10, x2: 14, z2: -5, floorType: 'wood', floorColor: 0xa17046 },
  { id: 'restaurant', label: 'Restaurant', x1: 6, z1: -5, x2: 14, z2: 6, floorType: 'wood', floorColor: 0xad7b4d },
  { id: 'storage', label: 'Storage', x1: -6, z1: 5, x2: 1, z2: 12, floorType: 'stone', floorColor: 0x7c7469 },
  { id: 'toilet', label: 'Toilet', x1: 6, z1: 6, x2: 12, z2: 12, floorType: 'tile', floorColor: 0xd8d1c2 },
];

export interface WallSeg {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  isExterior?: boolean;
}

// Exterior perimeter + interior partitions with wide, easy-to-navigate doorways (>= 2.8m wide)
export const WALL_SEGMENTS: WallSeg[] = [
  // North exterior (split for welcoming Front Entrance doorway x: 8.2..11.4!)
  { x1: -6, z1: -10, x2: 8.2, z2: -10, isExterior: true },
  { x1: 11.4, z1: -10, x2: 14, z2: -10, isExterior: true },
  // West exterior around kitchen & office
  { x1: -6, z1: -10, x2: -6, z2: -5, isExterior: true },
  { x1: -14, z1: -5, x2: -6, z2: -5, isExterior: true },
  { x1: -14, z1: -5, x2: -14, z2: 4, isExterior: true },
  { x1: -14, z1: 4, x2: -6, z2: 4, isExterior: true },
  { x1: -6, z1: 4, x2: -6, z2: 12, isExterior: true },
  // South exterior around storage
  { x1: -6, z1: 12, x2: 1, z2: 12, isExterior: true },
  { x1: 1, z1: 12, x2: 1, z2: 5, isExterior: true },
  // South exterior connecting Bar to Toilet
  { x1: 1, z1: 5, x2: 6, z2: 5, isExterior: true },
  { x1: 6, z1: 5, x2: 6, z2: 12, isExterior: true },
  { x1: 6, z1: 12, x2: 12, z2: 12, isExterior: true },
  { x1: 12, z1: 12, x2: 12, z2: 6, isExterior: true },
  { x1: 12, z1: 6, x2: 14, z2: 6, isExterior: true },
  // East exterior
  { x1: 14, z1: 6, x2: 14, z2: -10, isExterior: true },

  // Interior wall: Office <-> Kitchen (doorway z: -1.8 to 1.4)
  { x1: -6, z1: -5, x2: -6, z2: -1.8 },
  { x1: -6, z1: 1.4, x2: -6, z2: 4 },

  // Interior wall: Kitchen <-> Storage (doorway x: -4.2 to -0.8)
  { x1: -6, z1: 5, x2: -4.2, z2: 5 },
  { x1: -0.8, z1: 5, x2: 1, z2: 5 },

  // Interior wall: Kitchen <-> Hearth & Bar (open arch z: -6.8 to -3.6 and z: 0.4 to 3.6)
  { x1: 1, z1: -10, x2: 1, z2: -6.8 },
  { x1: 1, z1: -3.6, x2: 1, z2: 0.4 },
  { x1: 1, z1: 3.6, x2: 1, z2: 5 },

  // Interior wall: Hearth <-> Bar (short cozy divider on left)
  { x1: 1, z1: -4, x2: 3.2, z2: -4 },

  // Interior wall: Restaurant <-> Toilet (doorway x: 7.4 to 10.2)
  { x1: 6, z1: 6, x2: 7.4, z2: 6 },
  { x1: 10.2, z1: 6, x2: 12, z2: 6 },
];

// Cage location inside Storage (bottom-center of Storage room)
export const CAGE_POS = { x: -2.5, z: 9.6 };

// Mud-splashed Chef / Rat-Catcher car parked outside the Entrance on uneven mud!
export const CAR_POS = { x: 9.8, z: -15.4, yaw: 0.22 };

// Floor Plan poster mounted on Office west wall (like the screenshot!)
export const FLOOR_PLAN_POSTER = { x: -13.68, y: 1.48, z: 0.35 };

// Two Rat Nest shortcut arches matching the Floor Plan icons
export const NESTS: NestDef[] = [
  {
    id: 'nest-office',
    room: 'office',
    x: -13.35,
    z: -3.6,
    facingAngle: Math.PI / 2,
    signText: 'To Restaurant →',
  },
  {
    id: 'nest-restaurant',
    room: 'restaurant',
    x: 13.35,
    z: 4.1,
    facingAngle: -Math.PI / 2,
    signText: '← To Office',
  },
];

// Sabotage hotspots where mischievous rats nibble & make messes
export const SABOTAGE_SPOTS: SabotageSpotDef[] = [
  { id: 'sab-kitchen-cheese', room: 'kitchen', x: -2.6, z: -2.5, label: 'Prep Cheese', kind: 'cheese' },
  { id: 'sab-kitchen-bread', room: 'kitchen', x: -4.6, z: -7.5, label: 'Stove Pantry', kind: 'bread' },
  { id: 'sab-office-wires', room: 'office', x: -11.2, z: -1.8, label: 'Office Wires', kind: 'wires' },
  { id: 'sab-office-papers', room: 'office', x: -9.5, z: 2.2, label: 'Ledger Stack', kind: 'papers' },
  { id: 'sab-bar-bottles', room: 'bar', x: 4.3, z: 0.4, label: 'Bar Counter', kind: 'bottles' },
  { id: 'sab-dining-table', room: 'restaurant', x: 10.2, z: -0.4, label: 'Dinner Table', kind: 'cheese' },
  { id: 'sab-dining-south', room: 'restaurant', x: 10.0, z: 3.1, label: 'Buffet Plate', kind: 'bread' },
  { id: 'sab-toilet-roll', room: 'toilet', x: 9.0, z: 10.2, label: 'Toilet Roll', kind: 'toilet' },
];

// Solid furniture colliders (kept spacious so movement feels fluid!)
export const FURNITURE_COLLIDERS: AABB[] = [
  // Kitchen island
  { x1: -3.5, z1: -3.6, x2: -1.5, z2: -1.2, height: 1.0, label: 'Kitchen Island' },
  // Kitchen north counter + stove
  { x1: -5.5, z1: -9.6, x2: -0.6, z2: -8.1, height: 1.05, label: 'Stove Counter' },
  // Kitchen fridge
  { x1: -5.6, z1: -7.2, x2: -4.3, z2: -5.8, height: 2.4, label: 'Fridge' },
  // Office desk
  { x1: -12.3, z1: -2.4, x2: -10.0, z2: -0.9, height: 0.9, label: 'Office Desk' },
  // Office bookshelf
  { x1: -13.6, z1: 1.8, x2: -12.6, z2: 3.6, height: 2.5, label: 'Bookshelf' },
  // Hearth fireplace mantle
  { x1: 2.1, z1: -9.8, x2: 4.9, z2: -8.5, height: 2.2, label: 'Fireplace' },
  // Bar counter
  { x1: 2.6, z1: -2.3, x2: 3.8, z2: 2.4, height: 1.15, label: 'Bar Counter' },
  // Restaurant dining tables (keep wide lanes!)
  { x1: 8.6, z1: -2.8, x2: 10.6, z2: -1.2, height: 0.95, label: 'Dining Table' },
  { x1: 8.6, z1: 1.4, x2: 10.6, z2: 3.0, height: 0.95, label: 'Dining Table' },
  { x1: 11.9, z1: -8.4, x2: 13.5, z2: -6.9, height: 0.95, label: 'Coat Table' },
  // Storage crates & cage
  { x1: -5.5, z1: 8.6, x2: -4.1, z2: 11.4, height: 1.8, label: 'Crates' },
  { x1: -0.5, z1: 8.2, x2: 0.7, z2: 11.4, height: 1.8, label: 'Shelf' },
  { x1: CAGE_POS.x - 1.0, z1: CAGE_POS.z - 0.85, x2: CAGE_POS.x + 1.0, z2: CAGE_POS.z + 0.85, height: 1.25, label: 'Rat Cage' },
  // Toilet fixtures
  { x1: 10.6, z1: 9.4, x2: 11.8, z2: 11.4, height: 1.2, label: 'Toilet' },
  { x1: 6.4, z1: 10.4, x2: 8.0, z2: 11.7, height: 1.0, label: 'Sink' },
  // Parked muddy car outside the front Entrance
  { x1: 7.9, z1: -16.7, x2: 11.7, z2: -14.1, height: 1.9, label: 'Muddy Car' },
  // Low wooden fence enclosing front muddy courtyard (natural walkable yard bounds)
  { x1: 2.0, z1: -21.5, x2: 17.5, z2: -20.8, height: 1.2, label: 'Yard Fence' },
  { x1: 2.0, z1: -21.5, x2: 2.6, z2: -10.0, height: 1.2, label: 'Yard Fence' },
  { x1: 16.9, z1: -21.5, x2: 17.5, z2: -10.0, height: 1.2, label: 'Yard Fence' },
  { x1: 14.0, z1: -10.3, x2: 17.5, z2: -9.7, height: 1.2, label: 'Yard Fence' },
];

// Build exact wall AABBs once for collision checks
export function buildWallColliders(): AABB[] {
  const half = WALL_THICKNESS / 2;
  return WALL_SEGMENTS.map((s) => ({
    x1: Math.min(s.x1, s.x2) - half,
    x2: Math.max(s.x1, s.x2) + half,
    z1: Math.min(s.z1, s.z2) - half,
    z2: Math.max(s.z1, s.z2) + half,
    height: WALL_HEIGHT,
  }));
}

export const ALL_COLLIDERS: AABB[] = [...buildWallColliders(), ...FURNITURE_COLLIDERS];

export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[] = ALL_COLLIDERS,
): { x: number; z: number; hit: boolean } {
  let rx = x;
  let rz = z;
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const cx = Math.max(b.x1, Math.min(rx, b.x2));
      const cz = Math.max(b.z1, Math.min(rz, b.z2));
      const dx = rx - cx;
      const dz = rz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside box center fallback: push out along nearest edge
          const left = rx - b.x1;
          const right = b.x2 - rx;
          const top = rz - b.z1;
          const bottom = b.z2 - rz;
          const minEdge = Math.min(left, right, top, bottom);
          if (minEdge === left) rx = b.x1 - radius;
          else if (minEdge === right) rx = b.x2 + radius;
          else if (minEdge === top) rz = b.z1 - radius;
          else rz = b.z2 + radius;
        }
      }
    }
  }
  return { x: rx, z: rz, hit };
}

export function getRoomAt(x: number, z: number): RoomDef {
  for (const r of ROOMS) {
    if (x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) {
      return r;
    }
  }
  if (z < -10) {
    return {
      id: 'entrance',
      label: 'Muddy Yard',
      x1: 2,
      z1: -22,
      x2: 18,
      z2: -10,
      floorType: 'stone',
      floorColor: 0x5c422c,
    };
  }
  return ROOMS[1]; // kitchen fallback
}

export function getRoomLabel(roomId: RoomId): string {
  return ROOMS.find((r) => r.id === roomId)?.label ?? 'House';
}

// Clear spawn points inside rooms for rats (avoiding furniture colliders)
export const RAT_SPAWN_POINTS: Array<{ x: number; z: number; room: RoomId }> = [
  { x: -9.0, z: -0.2, room: 'office' },
  { x: -11.5, z: 2.2, room: 'office' },
  { x: -3.2, z: 2.5, room: 'kitchen' },
  { x: -0.2, z: -5.5, room: 'kitchen' },
  { x: 3.8, z: -6.2, room: 'hearth' },
  { x: 4.8, z: 1.8, room: 'bar' },
  { x: 9.8, z: -7.5, room: 'entrance' },
  { x: 7.5, z: 0.2, room: 'restaurant' },
  { x: 12.2, z: 1.4, room: 'restaurant' },
  { x: 11.4, z: 4.4, room: 'restaurant' },
  { x: 9.0, z: 8.4, room: 'toilet' },
  { x: -2.5, z: 6.4, room: 'storage' },
];

// Named low-poly rat cast — Lisa & Tom directly homage the attached screenshot!
export const RAT_PROFILES: RatProfile[] = [
  {
    id: 'lisa',
    name: 'Lisa',
    furColor: 0x9b5a3c,
    bellyColor: 0xbb7d5e,
    earColor: 0xd99696,
    speed: 3.4,
    curiosity: 0.9,
    accessory: 'none',
  },
  {
    id: 'tom',
    name: 'Tom',
    furColor: 0x8f939a,
    bellyColor: 0xb1b5bc,
    earColor: 0xdca0a4,
    speed: 3.15,
    curiosity: 0.95,
    accessory: 'fedora',
  },
  {
    id: 'pip',
    name: 'Pip',
    furColor: 0xc9a06b,
    bellyColor: 0xe3c396,
    earColor: 0xe3a8a8,
    speed: 3.85,
    curiosity: 0.78,
    accessory: 'chef',
  },
  {
    id: 'milo',
    name: 'Milo',
    furColor: 0x4c4847,
    bellyColor: 0x6f6966,
    earColor: 0xc98a8e,
    speed: 3.55,
    curiosity: 0.85,
    accessory: 'bandana',
  },
  {
    id: 'brie',
    name: 'Brie',
    furColor: 0xb88454,
    bellyColor: 0xd8aa7e,
    earColor: 0xe2a2a2,
    speed: 3.3,
    curiosity: 1.0,
    accessory: 'bowtie',
  },
  {
    id: 'gouda',
    name: 'Gouda',
    furColor: 0xd8d3c9,
    bellyColor: 0xeee9df,
    earColor: 0xe6a8ae,
    speed: 3.45,
    curiosity: 0.75,
    accessory: 'glasses',
  },
  {
    id: 'nibbles',
    name: 'Nibbles',
    furColor: 0x7e5446,
    bellyColor: 0xa27462,
    earColor: 0xd89a9c,
    speed: 4.05,
    curiosity: 0.8,
    accessory: 'bandana',
  },
  {
    id: 'whiskers',
    name: 'Whiskers',
    furColor: 0x6e737c,
    bellyColor: 0x9197a0,
    earColor: 0xdca0a4,
    speed: 3.95,
    curiosity: 0.88,
    accessory: 'fedora',
  },
];

// World bounds for SVG floor plan mapping (includes Muddy Yard + Car)
export const HOUSE_BOUNDS = {
  minX: -14.5,
  maxX: 17.5,
  minZ: -21.8,
  maxZ: 12.5,
};
