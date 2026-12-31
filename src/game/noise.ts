// Shared deterministic 2D procedural noise (value noise + fBM + domain warp)
// Used for both ground mud height/colour/wetness AND mud splatter dirt on the car.

function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function valueNoise2D(x: number, z: number, seed = 1337): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return mix(mix(a, b, fx), mix(c, d, fx), fz);
}

export function fbm2D(
  x: number,
  z: number,
  octaves = 5,
  seed = 1337,
  lacunarity = 2.04,
  gain = 0.5,
): number {
  let amp = 0.5;
  let freq = 1.0;
  let sum = 0.0;
  let norm = 0.0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

export function tileableFbm2D(
  u: number,
  v: number,
  period: number,
  octaves = 4,
  seed = 4242,
): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const p = period * freq;
    const x = u * p;
    const y = v * p;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smoothstep(x - ix);
    const fy = smoothstep(y - iy);

    const x0 = ((ix % p) + p) % p;
    const x1 = (x0 + 1) % p;
    const y0 = ((iy % p) + p) % p;
    const y1 = (y0 + 1) % p;

    const a = hash2(x0, y0, seed + o * 131);
    const b = hash2(x1, y0, seed + o * 131);
    const c = hash2(x0, y1, seed + o * 131);
    const d = hash2(x1, y1, seed + o * 131);

    sum += mix(mix(a, b, fx), mix(c, d, fx), fy) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0;
}

// Mud sample evaluated at world position (wx, wz) or car UV coordinates.
// Returns height offset, wetness (0 = dry dusty clay, 1 = glossy wet puddle),
// and a crisp RGB colour mixing dry ochre dirt, damp umber mud, and dark wet hollows.
export interface MudSample {
  height: number; // world Y offset relative to -0.08 baseline
  wetness: number; // 0..1 (low = dry, high = wet puddle)
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  roughness: number; // 0..255 (for linear roughnessMap)
}

export function sampleMudField(wx: number, wz: number, seed = 2026): MudSample {
  // Subtle domain warp for organic muddy swirls & puddles
  const warpX = fbm2D(wx * 0.14 + 3.1, wz * 0.14 - 1.7, 3, seed + 11) - 0.5;
  const warpZ = fbm2D(wx * 0.14 - 2.3, wz * 0.14 + 4.9, 3, seed + 29) - 0.5;

  const macro = fbm2D(wx * 0.16 + warpX * 1.6, wz * 0.16 + warpZ * 1.6, 5, seed);
  const micro = fbm2D(wx * 0.72, wz * 0.72, 3, seed + 71);
  const grit = valueNoise2D(wx * 2.4, wz * 2.4, seed + 109);

  // Subtle tire-track ruts curving toward the parked car outside the Entrance
  const rutCenterX = 9.8 + Math.sin(wz * 0.12) * 0.85;
  const rutLeft = Math.exp(-Math.pow((wx - (rutCenterX - 0.92)) / 0.42, 2));
  const rutRight = Math.exp(-Math.pow((wx - (rutCenterX + 0.92)) / 0.42, 2));
  const inDriveway = wz < -10.2 && wz > -26.0 ? 1 : 0;
  const rutFactor = Math.max(rutLeft, rutRight) * inDriveway;

  // Uneven height: low hollows hold wet puddles, high ridges stay dry & dusty
  let height = (macro - 0.48) * 0.58 + (micro - 0.5) * 0.14 + (grit - 0.5) * 0.04;
  height -= rutFactor * 0.16;

  // Wetness inversely tracks height + extra dampness inside ruts
  const puddleRaw = clamp01((0.5 - macro) * 2.8 + rutFactor * 0.65 - (micro - 0.5) * 0.45);
  const wetness = smoothstep(puddleRaw);

  // Dry dusty clay-brown (high spots)
  const dryR = 128 + (grit - 0.5) * 22;
  const dryG = 96 + (grit - 0.5) * 18;
  const dryB = 64 + (grit - 0.5) * 14;

  // Damp mid-tone rich earth
  const dampR = 84 + (micro - 0.5) * 16;
  const dampG = 58 + (micro - 0.5) * 12;
  const dampB = 38 + (micro - 0.5) * 9;

  // Wet glossy dark mud puddle
  const wetR = 38 + (grit - 0.5) * 8;
  const wetG = 28 + (grit - 0.5) * 6;
  const wetB = 20 + (grit - 0.5) * 6;

  const t1 = clamp01(wetness * 1.6);
  const t2 = clamp01((wetness - 0.42) * 1.85);
  const r = Math.round(mix(mix(dryR, dampR, t1), wetR, t2));
  const g = Math.round(mix(mix(dryG, dampG, t1), wetG, t2));
  const b = Math.round(mix(mix(dryB, dampB, t1), wetB, t2));

  // Roughness: dry patches matte (~0.95 -> 242), wet mud glossy (~0.12 -> 30)
  const rough01 = mix(0.95, 0.12, smoothstep(clamp01(wetness * 1.1)));
  const roughness = Math.round(clamp01(rough01 + (grit - 0.5) * 0.06) * 255);

  return { height, wetness, r, g, b, roughness };
}

// Compute the exact ground Y at any world (x, z), flattened safely underneath the house interior!
export function groundHeightAt(wx: number, wz: number): number {
  const insideHouse = wx > -14.8 && wx < 14.8 && wz > -10.8 && wz < 12.8;
  if (insideHouse) return -0.06;

  // Smooth transition apron extending 2.6m outside house footprint so mud never clips walls/floors
  const dx = Math.max(-14.8 - wx, 0, wx - 14.8);
  const dz = Math.max(-10.8 - wz, 0, wz - 12.8);
  const distOut = Math.hypot(dx, dz);
  const blend = smoothstep(clamp01(distOut / 2.6));

  const sample = sampleMudField(wx, wz);
  // Keep mud slightly lower under doorway porch, rising naturally outside
  return mix(-0.06, -0.04 + sample.height, blend);
}

// Shared mud-splash dirt mask for painting the EXACT SAME procedural noise onto the car!
export function sampleCarDirtMask(u: number, v: number, seed = 2026): {
  coverage: number; // 0 = clean paint, 1 = thick mud splash
  r: number;
  g: number;
  b: number;
  roughness: number;
  wetness: number;
} {
  // v = 0 is bottom of car (near wheels/mud), v = 1 is roof
  const nMacro = tileableFbm2D(u, v, 6, 4, seed);
  const nSplash = tileableFbm2D(u * 2.1 + 0.37, v * 2.4 + 0.19, 8, 3, seed + 53);
  const nSpeck = tileableFbm2D(u * 4.5, v * 4.5, 10, 2, seed + 131);

  // Heavy mud around lower panels & arching upward over wheel-wells
  const wheelArchBoost =
    Math.exp(-Math.pow((u - 0.22) / 0.11, 2)) +
    Math.exp(-Math.pow((u - 0.78) / 0.11, 2));
  const verticalFalloff = clamp01(1.0 - v * 1.38 + wheelArchBoost * 0.28);

  const splashSignal = nMacro * 0.52 + nSplash * 0.34 + nSpeck * 0.14;
  const threshold = 0.52 - verticalFalloff * 0.48;
  const coverage = smoothstep(clamp01((splashSignal - threshold) * 4.5));

  // Sample the exact same mud colour/wetness field so car dirt matches the ground!
  const mud = sampleMudField(u * 14 + nSplash * 2.2, v * 10 - nMacro * 1.8, seed);

  return {
    coverage,
    r: mud.r,
    g: mud.g,
    b: mud.b,
    roughness: mud.roughness,
    wetness: mud.wetness,
  };
}
