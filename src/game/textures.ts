import * as THREE from 'three';
import { groundHeightAt, mix, sampleCarDirtMask, sampleMudField } from './noise';

function applyTextureDefaults(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function applySmoothFiltering(tex: THREE.CanvasTexture, maxAniso: number, isColor: boolean): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  maxAniso: number,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sctx = srcCanvas.getContext('2d')!;
  const src = sctx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d')!;
  const dst = octx.createImageData(w, h);

  const sample = (x: number, y: number): number => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * w + x) * 4;
      dst.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      dst.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst.data[i + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return applyTextureDefaults(new THREE.CanvasTexture(out), maxAniso, false, repeatX, repeatY);
}

export function createWoodFloorTextures(maxAniso: number, size = 1024): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  const sc = size / 512;
  const planks = 8;
  const ph = size / planks;

  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    const tone = 148 + ((i * 37) % 36) - 18;
    const r = Math.min(255, tone + 28);
    const g = Math.min(255, tone - 8);
    const bl = Math.max(0, tone - 48);
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(0, y, size, ph);

    const bt = 148 + ((i * 19) % 32);
    bctx.fillStyle = `rgb(${bt},${bt},${bt})`;
    bctx.fillRect(0, y, size, ph);

    // Satin polished plank centers, slightly rougher worn edges
    const rt = 104 + ((i * 29) % 36);
    rctx.fillStyle = `rgb(${rt},${rt},${rt})`;
    rctx.fillRect(0, y, size, ph);

    // Subtle warm plank-center sheen gradient
    const sheen = ctx.createLinearGradient(0, y, 0, y + ph);
    sheen.addColorStop(0, 'rgba(20, 10, 4, 0.16)');
    sheen.addColorStop(0.14, 'rgba(255, 226, 182, 0.1)');
    sheen.addColorStop(0.55, 'rgba(255, 232, 198, 0.04)');
    sheen.addColorStop(1, 'rgba(20, 10, 4, 0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, y, size, ph);

    // Crisp warm bevel highlight along top edge of each board
    ctx.fillStyle = 'rgba(255, 228, 184, 0.18)';
    ctx.fillRect(0, y + 3 * sc, size, 1.8 * sc);

    // Dense fine wood grain streaks + cathedral variation
    const grainCount = Math.round(44 * Math.min(1.5, sc));
    for (let s = 0; s < grainCount; s++) {
      const sy = y + Math.random() * ph;
      const dark = Math.random() > 0.28;
      ctx.strokeStyle = dark
        ? `rgba(54, 28, 10, ${0.05 + Math.random() * 0.095})`
        : `rgba(218, 168, 112, ${0.04 + Math.random() * 0.06})`;
      ctx.lineWidth = (0.8 + Math.random() * 1.4) * sc;
      const wave = (Math.random() - 0.5) * 6 * sc;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(size * 0.33, sy + wave, size * 0.66, sy - wave * 0.8, size, sy);
      ctx.stroke();

      bctx.strokeStyle = dark
        ? `rgba(88, 88, 88, ${0.1 + Math.random() * 0.12})`
        : `rgba(182, 182, 182, ${0.06 + Math.random() * 0.08})`;
      bctx.lineWidth = Math.max(1, 0.9 * sc);
      bctx.beginPath();
      bctx.moveTo(0, sy);
      bctx.bezierCurveTo(size * 0.33, sy + wave, size * 0.66, sy - wave * 0.8, size, sy);
      bctx.stroke();

      rctx.strokeStyle = `rgba(168, 168, 168, ${0.07 + Math.random() * 0.1})`;
      rctx.beginPath();
      rctx.moveTo(0, sy);
      rctx.lineTo(size, sy);
      rctx.stroke();
    }

    // Occasional organic wood knot
    if (i % 2 === 0) {
      const kx = ((i * 211 + 130) % (size - 160 * sc)) + 80 * sc;
      const ky = y + ph * (0.35 + ((i * 13) % 30) / 100);
      const kr = (7 + (i % 4) * 2) * sc;
      ctx.fillStyle = 'rgba(46, 24, 10, 0.42)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 1.8, kr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(58, 30, 12, 0.28)';
      ctx.lineWidth = 1.4 * sc;
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 2.6, kr * 1.05, 0, 0, Math.PI * 2);
      ctx.stroke();
      bctx.fillStyle = 'rgba(60, 60, 60, 0.45)';
      bctx.beginPath();
      bctx.ellipse(kx, ky, kr * 1.7, kr * 0.68, 0, 0, Math.PI * 2);
      bctx.fill();
    }

    // Crisp horizontal bevel seam
    ctx.fillStyle = 'rgba(26, 12, 6, 0.62)';
    ctx.fillRect(0, y, size, 2.8 * sc);
    bctx.fillStyle = 'rgb(18, 18, 18)';
    bctx.fillRect(0, y, size, 3.6 * sc);
    rctx.fillStyle = 'rgb(238, 238, 238)';
    rctx.fillRect(0, y, size, 3.6 * sc);

    // Vertical plank joint
    const jx = ((i * 173 + 90) % (size - 80 * sc)) + 40 * sc;
    ctx.fillStyle = 'rgba(26, 12, 6, 0.56)';
    ctx.fillRect(jx, y, 2.8 * sc, ph);
    bctx.fillStyle = 'rgb(24, 24, 24)';
    bctx.fillRect(jx, y, 3.2 * sc, ph);
    rctx.fillStyle = 'rgb(232, 232, 232)';
    rctx.fillRect(jx, y, 3.2 * sc, ph);

    // Subtle recessed iron nail dots
    ctx.fillStyle = 'rgba(36, 20, 10, 0.72)';
    ctx.beginPath();
    ctx.arc(jx - 8 * sc, y + 12 * sc, 2.0 * sc, 0, Math.PI * 2);
    ctx.arc(jx + 11 * sc, y + ph - 12 * sc, 2.0 * sc, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = 'rgb(40, 40, 40)';
    bctx.beginPath();
    bctx.arc(jx - 8 * sc, y + 12 * sc, 2.2 * sc, 0, Math.PI * 2);
    bctx.arc(jx + 11 * sc, y + ph - 12 * sc, 2.2 * sc, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(b), maxAniso, false, 2, 2),
    normalMap: heightCanvasToNormalTexture(b, 3.6, maxAniso, 2, 2),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 2, 2),
  };
}

export function createTileFloorTextures(maxAniso: number, size = 512): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  const sc = size / 256;
  const n = 4;
  const ts = size / n;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const dark = (row + col) % 2 === 0;
      const x0 = col * ts;
      const y0 = row * ts;
      ctx.fillStyle = dark ? '#4c5960' : '#e7dfd0';
      ctx.fillRect(x0, y0, ts, ts);

      // Subtle inner tile porcelain glaze sheen gradient
      const g = ctx.createLinearGradient(x0, y0, x0 + ts, y0 + ts);
      g.addColorStop(0, dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.22)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
      g.addColorStop(1, 'rgba(0,0,0,0.1)');
      ctx.fillStyle = g;
      ctx.fillRect(x0 + 2 * sc, y0 + 2 * sc, ts - 4 * sc, ts - 4 * sc);

      // Delicate marble veining on cream tiles & slate speckle on dark tiles
      for (let v = 0; v < 4; v++) {
        ctx.strokeStyle = dark
          ? `rgba(180, 198, 210, ${0.06 + Math.random() * 0.06})`
          : `rgba(130, 118, 98, ${0.07 + Math.random() * 0.08})`;
        ctx.lineWidth = (0.7 + Math.random() * 1.1) * sc;
        const sx = x0 + Math.random() * ts * 0.4;
        const sy = y0 + Math.random() * ts;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(x0 + ts * 0.5, sy + (Math.random() - 0.5) * ts * 0.35, x0 + ts - 4 * sc, y0 + Math.random() * ts);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(28,31,34,0.58)';
      ctx.lineWidth = 2.8 * sc;
      ctx.strokeRect(x0 + sc, y0 + sc, ts - 2 * sc, ts - 2 * sc);

      bctx.fillStyle = 'rgb(225,225,225)';
      bctx.fillRect(x0 + 3 * sc, y0 + 3 * sc, ts - 6 * sc, ts - 6 * sc);
      bctx.strokeStyle = 'rgb(22,22,22)';
      bctx.lineWidth = 4.6 * sc;
      bctx.strokeRect(x0 + sc, y0 + sc, ts - 2 * sc, ts - 2 * sc);

      // Shiny porcelain tile centers (~0.14), matte recessed grout lines (~0.93)
      rctx.fillStyle = dark ? 'rgb(42,42,42)' : 'rgb(34,34,34)';
      rctx.fillRect(x0 + 3 * sc, y0 + 3 * sc, ts - 6 * sc, ts - 6 * sc);
      rctx.strokeStyle = 'rgb(238,238,238)';
      rctx.lineWidth = 4.6 * sc;
      rctx.strokeRect(x0 + sc, y0 + sc, ts - 2 * sc, ts - 2 * sc);
    }
  }
  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 2, 2),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(b), maxAniso, false, 2, 2),
    normalMap: heightCanvasToNormalTexture(b, 4.2, maxAniso, 2, 2),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 2, 2),
  };
}

export function createStoneFloorTextures(maxAniso: number, size = 512): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  const sc = size / 256;
  ctx.fillStyle = '#474038';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(24,24,24)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(248,248,248)';
  rctx.fillRect(0, 0, size, size);

  const rows = 4;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3;
    const cw = size / cols;
    const off = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const sx = k * cw + off + 3 * sc;
      const sy = r * rh + 3 * sc;
      const sw = cw - 6 * sc;
      const sh = rh - 6 * sc;
      const shade = 110 + (((r * 13 + k * 29) & 31) - 12);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 8})`;
      ctx.fillRect(sx, sy, sw, sh);

      // Chiseled edge highlight
      ctx.strokeStyle = 'rgba(255, 240, 218, 0.14)';
      ctx.lineWidth = 1.6 * sc;
      ctx.strokeRect(sx + sc, sy + sc, sw - 2 * sc, sh - 2 * sc);

      const bh = 172 + (shade % 52);
      bctx.fillStyle = `rgb(${bh}, ${bh}, ${bh})`;
      bctx.fillRect(sx, sy, sw, sh);

      // Fine mineral pitting & chiseled surface grain
      for (let p = 0; p < 28; p++) {
        const px = sx + Math.random() * sw;
        const py = sy + Math.random() * sh;
        const ps = (1.5 + Math.random() * 2.5) * sc;
        const light = Math.random() > 0.5;
        ctx.fillStyle = light ? 'rgba(230,220,205,0.08)' : 'rgba(28,22,18,0.12)';
        ctx.fillRect(px, py, ps, ps);
        bctx.fillStyle = light ? 'rgba(215,215,215,0.3)' : 'rgba(90,90,90,0.35)';
        bctx.fillRect(px, py, ps, ps);
      }

      const rhVal = 158 + ((k * 17 + r * 23) & 47);
      rctx.fillStyle = `rgb(${rhVal}, ${rhVal}, ${rhVal})`;
      rctx.fillRect(sx, sy, sw, sh);
    }
  }
  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 2.5, 2.5),
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(b), maxAniso, false, 2.5, 2.5),
    normalMap: heightCanvasToNormalTexture(b, 4.6, maxAniso, 2.5, 2.5),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 2.5, 2.5),
  };
}

export function createWainscotWallTexture(maxAniso: number, w = 512, h = 1024): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = 'rgb(125,125,125)';
  bctx.fillRect(0, 0, w, h);

  const sx = w / 256;
  const sy = h / 512;

  // Warm parchment-plaster upper wall
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.64);
  grad.addColorStop(0, '#cfa97e');
  grad.addColorStop(1, '#ba9062');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h * 0.64);

  // Fine plaster trowel texture (with crisp height relief)
  const speckCount = Math.round(1400 * sx);
  for (let i = 0; i < speckCount; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h * 0.62;
    const bright = Math.random() > 0.5;
    const ps = (1.5 + Math.random() * 2.5) * sx;
    ctx.fillStyle = bright ? 'rgba(255,240,215,0.075)' : 'rgba(78,48,22,0.068)';
    ctx.fillRect(px, py, ps, ps * 0.85);
    bctx.fillStyle = bright ? 'rgb(144,144,144)' : 'rgb(106,106,106)';
    bctx.fillRect(px, py, ps, ps * 0.85);
  }

  // Dark walnut wainscot panels lower section (echoing the screenshot's rich wood panels!)
  ctx.fillStyle = '#4c2a19';
  ctx.fillRect(0, h * 0.64, w, h * 0.36);
  bctx.fillStyle = 'rgb(102,102,102)';
  bctx.fillRect(0, h * 0.64, w, h * 0.36);

  const panels = 4;
  const pw = w / panels;
  for (let i = 0; i < panels; i++) {
    const px = i * pw + 5 * sx;
    const py = h * 0.67;
    const rw = pw - 10 * sx;
    const rh = h * 0.28;
    ctx.fillStyle = '#63361f';
    ctx.fillRect(px, py, rw, rh);

    // Fine vertical walnut grain lines inside each raised panel
    for (let g = 0; g < 10; g++) {
      const gx = px + (g + 0.5) * (rw / 10);
      ctx.strokeStyle = `rgba(38, 18, 8, ${0.08 + Math.random() * 0.08})`;
      ctx.lineWidth = Math.max(1, 0.9 * sx);
      ctx.beginPath();
      ctx.moveTo(gx, py + 2 * sy);
      ctx.lineTo(gx + (Math.random() - 0.5) * 3 * sx, py + rh - 2 * sy);
      ctx.stroke();
    }

    ctx.strokeStyle = '#361c0e';
    ctx.lineWidth = 3 * sx;
    ctx.strokeRect(px, py, rw, rh);

    // Inner highlight molding line
    ctx.strokeStyle = 'rgba(218, 158, 102, 0.16)';
    ctx.lineWidth = 1.4 * sx;
    ctx.strokeRect(px + 5 * sx, py + 5 * sy, rw - 10 * sx, rh - 10 * sy);

    // Raised bevel panel height
    bctx.fillStyle = 'rgb(192,192,192)';
    bctx.fillRect(px + 3 * sx, py + 4 * sy, rw - 6 * sx, rh - 8 * sy);
    bctx.strokeStyle = 'rgb(42,42,42)';
    bctx.lineWidth = 4 * sx;
    bctx.strokeRect(px, py, rw, rh);
  }

  // Chair rail & baseboard (raised protruding moldings!)
  ctx.fillStyle = '#3a1f10';
  ctx.fillRect(0, h * 0.625, w, 14 * sy);
  ctx.fillStyle = 'rgba(255, 224, 178, 0.14)';
  ctx.fillRect(0, h * 0.625, w, 2.5 * sy);
  bctx.fillStyle = 'rgb(240,240,240)';
  bctx.fillRect(0, h * 0.625, w, 14 * sy);

  ctx.fillStyle = '#2a160a';
  ctx.fillRect(0, h * 0.96, w, h * 0.04);
  bctx.fillStyle = 'rgb(230,230,230)';
  bctx.fillRect(0, h * 0.96, w, h * 0.04);

  // Baked vertical Ambient Occlusion (ceiling seam, under chair rail, floor seam)
  const ceilAO = ctx.createLinearGradient(0, 0, 0, h * 0.22);
  ceilAO.addColorStop(0, 'rgba(18, 10, 5, 0.56)');
  ceilAO.addColorStop(0.5, 'rgba(18, 10, 5, 0.18)');
  ceilAO.addColorStop(1, 'rgba(18, 10, 5, 0)');
  ctx.fillStyle = ceilAO;
  ctx.fillRect(0, 0, w, h * 0.22);

  const railAO = ctx.createLinearGradient(0, h * 0.648, 0, h * 0.72);
  railAO.addColorStop(0, 'rgba(15, 8, 4, 0.52)');
  railAO.addColorStop(1, 'rgba(15, 8, 4, 0)');
  ctx.fillStyle = railAO;
  ctx.fillRect(0, h * 0.648, w, h * 0.08);

  const floorAO = ctx.createLinearGradient(0, h * 0.8, 0, h);
  floorAO.addColorStop(0, 'rgba(15, 8, 4, 0)');
  floorAO.addColorStop(0.65, 'rgba(15, 8, 4, 0.28)');
  floorAO.addColorStop(1, 'rgba(12, 6, 3, 0.64)');
  ctx.fillStyle = floorAO;
  ctx.fillRect(0, h * 0.8, w, h * 0.2);

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(b, 3.6, maxAniso, 1, 1),
  };
}

// Smooth linear gradient AO strip for wall-to-floor & wall-to-ceiling creases
export function createEdgeAOTexture(): THREE.CanvasTexture {
  const w = 16;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(14, 8, 4, 0.62)');
  grad.addColorStop(0.32, 'rgba(14, 8, 4, 0.28)');
  grad.addColorStop(0.68, 'rgba(14, 8, 4, 0.08)');
  grad.addColorStop(1, 'rgba(14, 8, 4, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft rounded rectangular contact AO decal for underneath furniture & vehicles
export function createRectAOTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const pad = t * 28;
    const alpha = 0.05 + t * 0.065;
    ctx.fillStyle = `rgba(14, 8, 4, ${alpha.toFixed(3)})`;
    const r = 24 - t * 10;
    ctx.beginPath();
    ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, Math.max(4, r));
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(20, 12, 6, 0.55)');
  grad.addColorStop(0.55, 'rgba(20, 12, 6, 0.22)');
  grad.addColorStop(1, 'rgba(20, 12, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRugTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#7e2a23';
  ctx.fillRect(0, 0, w, h);

  // Subtle woven wool yarn micro-weave
  for (let y = 0; y < h; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,220,180,0.035)' : 'rgba(24,8,6,0.045)';
    ctx.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255,210,165,0.025)' : 'rgba(20,6,4,0.03)';
    ctx.fillRect(x, 0, 2, h);
  }

  ctx.strokeStyle = '#d7ab66';
  ctx.lineWidth = 28;
  ctx.strokeRect(40, 40, w - 80, h - 80);

  ctx.strokeStyle = '#4c1814';
  ctx.lineWidth = 12;
  ctx.strokeRect(84, 84, w - 168, h - 168);

  // Inner ornate corner flourishes
  ctx.strokeStyle = '#e1bc7a';
  ctx.lineWidth = 5;
  ctx.strokeRect(104, 104, w - 208, h - 208);

  ctx.fillStyle = '#99372c';
  ctx.beginPath();
  ctx.moveTo(w / 2, 128);
  ctx.lineTo(w - 184, h / 2);
  ctx.lineTo(w / 2, h - 128);
  ctx.lineTo(184, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d7ab66';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Central gold medallion
  ctx.fillStyle = '#681f18';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e3bd77';
  ctx.lineWidth = 6;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// Recreate the iconic pinned parchment Floor Plan board from the reference screenshot! (Ultra HD 1280x960)
export function createFloorPlanPosterTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1280;
  const h = 960;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);

  // Aged cream parchment
  const grad = ctx.createLinearGradient(0, 0, 640, 480);
  grad.addColorStop(0, '#f4e1ad');
  grad.addColorStop(0.58, '#e6cb89');
  grad.addColorStop(1, '#d1af6a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 480);

  // Subtle parchment paper fibers & vignette edge warmth
  for (let i = 0; i < 420; i++) {
    const px = Math.random() * 640;
    const py = Math.random() * 480;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 96, 48, 0.045)' : 'rgba(255, 248, 224, 0.06)';
    ctx.fillRect(px, py, 2 + Math.random() * 8, 1);
  }
  ctx.strokeStyle = 'rgba(108, 76, 36, 0.25)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 630, 470);

  // Title
  ctx.fillStyle = '#261a10';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Floor plan', 320, 48);

  // Map frame area
  ctx.strokeStyle = '#533d26';
  ctx.fillStyle = 'rgba(130, 100, 62, 0.22)';
  ctx.lineWidth = 6;

  const mapX = (wx: number) => 330 + wx * 17.5;
  const mapY = (wz: number) => 245 + wz * 17.5;

  // Draw room blocks
  const drawRoom = (x1: number, z1: number, x2: number, z2: number, label: string) => {
    const px = mapX(x1);
    const py = mapY(z1);
    const rw = mapX(x2) - px;
    const rh = mapY(z2) - py;
    ctx.fillStyle = 'rgba(165, 134, 88, 0.35)';
    ctx.fillRect(px, py, rw, rh);
    ctx.strokeRect(px, py, rw, rh);
    ctx.fillStyle = '#24180f';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, px + rw / 2, py + rh / 2 + 5);
  };

  drawRoom(-14, -5, -6, 4, 'Office');
  drawRoom(-6, -10, 1, 5, 'Kitchen');
  drawRoom(1, -10, 6, -4, 'Hearth');
  drawRoom(1, -4, 6, 5, 'Bar');
  drawRoom(6, -10, 14, -5, 'Entrance');
  drawRoom(6, -5, 14, 6, 'Restaurant');
  drawRoom(-6, 5, 1, 12, 'Storage');
  drawRoom(6, 6, 12, 12, 'Toilet');

  // Nest icons (black circle with arch)
  const drawNestIcon = (x: number, y: number) => {
    ctx.fillStyle = '#231910';
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2dca0';
    ctx.beginPath();
    ctx.arc(x, y + 3, 7, Math.PI, 0);
    ctx.lineTo(x + 7, y + 8);
    ctx.lineTo(x - 7, y + 8);
    ctx.closePath();
    ctx.fill();
  };
  drawNestIcon(mapX(-13.4), mapY(-3.5));
  drawNestIcon(mapX(13.4), mapY(4.0));

  // Cage icon
  const drawCageIcon = (x: number, y: number) => {
    ctx.fillStyle = '#231910';
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2dca0';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 8, y - 7, 16, 14);
    for (let i = -4; i <= 4; i += 4) {
      ctx.beginPath();
      ctx.moveTo(x + i, y - 7);
      ctx.lineTo(x + i, y + 7);
      ctx.stroke();
    }
  };
  drawCageIcon(mapX(-2.5), mapY(9.8));

  // Legend (left lower corner, matching the screenshot!)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#231910';
  ctx.font = 'bold 17px sans-serif';
  drawNestIcon(68, 342);
  ctx.fillText('Nest', 94, 348);
  drawCageIcon(68, 386);
  ctx.fillText('Cage', 94, 392);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createDirectionSignTexture(text: string, maxAniso = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.fillStyle = '#e7b93c';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#d39f22';
  ctx.fillRect(0, 0, 256, 28);
  ctx.strokeStyle = 'rgba(84, 52, 12, 0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 186);
  ctx.fillStyle = '#22170d';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  const words = text.split(' ');
  words.forEach((w, i) => {
    ctx.fillText(w, 128, 86 + i * 38);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMenuBoardTexture(maxAniso = 8): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.fillStyle = '#1e2521';
  ctx.fillRect(0, 0, 256, 320);
  // Subtle chalk dust grain
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = 'rgba(240,235,220,0.03)';
    ctx.fillRect(Math.random() * 256, Math.random() * 320, 2, 2);
  }
  ctx.strokeStyle = '#6f4a2a';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 302);
  ctx.strokeStyle = '#472d18';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 284);
  ctx.fillStyle = '#f2e4c2';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('TONIGHT', 128, 66);
  ctx.strokeStyle = '#d2b482';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(46, 82);
  ctx.lineTo(210, 82);
  ctx.stroke();
  ctx.font = '18px Georgia, serif';
  ctx.fillText('Aged Cheddar .... $9', 128, 130);
  ctx.fillText('Garlic Bread .... $6', 128, 168);
  ctx.fillText('Warm Soup ....... $8', 128, 206);
  ctx.fillStyle = '#e7a948';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('NO RATS ALLOWED!', 128, 268);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createNameBadgeSprite(name: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.clearRect(0, 0, 256, 72);
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1b1109';
  ctx.strokeText(name, 128, 36);
  ctx.fillStyle = '#fff9ec';
  ctx.fillText(name, 128, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.18, 0.34, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export function createEmoteTexture(kind: 'alert' | 'cheese' | 'stun' | 'heart' | 'nibble'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 96, 96);

  if (kind === 'alert') {
    ctx.fillStyle = '#df3f2c';
    ctx.beginPath();
    ctx.arc(48, 48, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff8eb';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#fff8eb';
    ctx.font = '900 56px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 48, 50);
  } else if (kind === 'cheese') {
    ctx.fillStyle = '#f5bf32';
    ctx.strokeStyle = '#5c3b10';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(16, 68);
    ctx.lineTo(80, 68);
    ctx.lineTo(64, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d18e12';
    ctx.beginPath();
    ctx.arc(44, 54, 6, 0, Math.PI * 2);
    ctx.arc(62, 58, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'stun') {
    ctx.strokeStyle = '#ffd54a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(48, 48, 28, 0, Math.PI * 1.6);
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 74, 34);
  } else if (kind === 'nibble') {
    ctx.fillStyle = '#e87a24';
    ctx.beginPath();
    ctx.arc(48, 48, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff5df';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#fff5df';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('~', 48, 50);
  } else {
    ctx.fillStyle = '#9aa0a8';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 48, 50);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// World-mapped procedural mud textures (colour, linear bump, linear roughness)
// matching the displaced heightfield so dry ridges are matte clay and wet hollows are glossy dark mud.
export function createMudGroundTextures(
  maxAniso: number,
  worldSize = 110,
  size = 1024,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
} {
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const normCtx = normCanvas.getContext('2d')!;
  const normImg = normCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(size, size);

  // First pass: fill albedo, roughness, and store raw float heightfield for normal + AO derivation
  const heights = new Float32Array(size * size);
  const half = worldSize * 0.5;
  const texelWorld = worldSize / (size - 1);

  for (let py = 0; py < size; py++) {
    const v = py / (size - 1);
    const wz = -half + v * worldSize;
    for (let px = 0; px < size; px++) {
      const u = px / (size - 1);
      const wx = -half + u * worldSize;
      const m = sampleMudField(wx, wz);

      heights[py * size + px] = m.height;

      const i = (py * size + px) * 4;
      colImg.data[i] = m.r;
      colImg.data[i + 1] = m.g;
      colImg.data[i + 2] = m.b;
      colImg.data[i + 3] = 255;

      roughImg.data[i] = m.roughness;
      roughImg.data[i + 1] = m.roughness;
      roughImg.data[i + 2] = m.roughness;
      roughImg.data[i + 3] = 255;
    }
  }

  // Second pass: tangent-space normal map + multi-radius horizon cavity Ambient Occlusion map
  const strength = 3.2;
  const sampleH = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(size - 1, x));
    const cy = Math.max(0, Math.min(size - 1, y));
    return heights[cy * size + cx];
  };
  const aoOffsets: Array<[number, number]> = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [3, 0], [-3, 0], [0, 3], [0, -3],
    [2, 2], [-2, 2], [2, -2], [-2, -2],
  ];

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const hc = sampleH(px, py);
      const tl = sampleH(px - 1, py - 1);
      const tc = sampleH(px, py - 1);
      const tr = sampleH(px + 1, py - 1);
      const ml = sampleH(px - 1, py);
      const mr = sampleH(px + 1, py);
      const bl = sampleH(px - 1, py + 1);
      const bc = sampleH(px, py + 1);
      const br = sampleH(px + 1, py + 1);

      const dX = ((tr + 2 * mr + br) - (tl + 2 * ml + bl)) / (8 * texelWorld);
      const dZ = ((bl + 2 * bc + br) - (tl + 2 * tc + tr)) / (8 * texelWorld);

      let nx = -dX * strength;
      let ny = dZ * strength; // flip V for OpenGL tangent-space normal convention (+Y up)
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      // Horizon/cavity AO: hollows surrounded by taller ridges occlude ambient sky light!
      let occ = 0;
      for (let k = 0; k < aoOffsets.length; k++) {
        const diff = sampleH(px + aoOffsets[k][0], py + aoOffsets[k][1]) - hc;
        if (diff > 0) occ += Math.min(0.18, diff * 1.45);
      }
      const cavityAO = Math.max(0.32, Math.min(1.0, 1.0 - occ * 0.65));
      const aoByte = Math.round(cavityAO * 255);

      const i = (py * size + px) * 4;
      normImg.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      normImg.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normImg.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normImg.data[i + 3] = 255;

      aoImg.data[i] = aoByte;
      aoImg.data[i + 1] = aoByte;
      aoImg.data[i + 2] = aoByte;
      aoImg.data[i + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  normCtx.putImageData(normImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  const map = applySmoothFiltering(new THREE.CanvasTexture(colCanvas), maxAniso, true);
  const normalMap = applySmoothFiltering(new THREE.CanvasTexture(normCanvas), maxAniso, false);
  const roughnessMap = applySmoothFiltering(new THREE.CanvasTexture(roughCanvas), maxAniso, false);
  const aoMap = applySmoothFiltering(new THREE.CanvasTexture(aoCanvas), maxAniso, false);

  return { map, normalMap, roughnessMap, aoMap };
}

// Splashes the EXACT SAME procedural mud noise onto the car's paint, fenders, & bumpers
export function createCarMudTextures(
  maxAniso: number,
  baseHex: [number, number, number] = [212, 184, 134],
  paintRoughness = 0.34,
  w = 1024,
  h = 512,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
} {

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(w, h);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const normCtx = normCanvas.getContext('2d')!;
  const normImg = normCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(w, h);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = w;
  aoCanvas.height = h;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(w, h);

  const baseRByte = Math.round(paintRoughness * 255);
  const heights = new Float32Array(w * h);

  for (let py = 0; py < h; py++) {
    // Canvas y=0 is top (roof -> v=1), y=h-1 is bottom (muddy rocker -> v=0)
    const v = 1 - py / (h - 1);
    // Natural vertical car-body ambient occlusion (darker near muddy underside, brighter toward roof)
    const underAO = 0.56 + Math.min(1, v * 1.45) * 0.44;
    for (let px = 0; px < w; px++) {
      const u = px / (w - 1);
      const d = sampleCarDirtMask(u, v);

      // Raised crust height where mud splashed thickly onto the paint
      heights[py * w + px] = d.coverage * (0.65 + (1 - d.wetness) * 0.35);

      const i = (py * w + px) * 4;
      colImg.data[i] = Math.round(mix(baseHex[0], d.r, d.coverage));
      colImg.data[i + 1] = Math.round(mix(baseHex[1], d.g, d.coverage));
      colImg.data[i + 2] = Math.round(mix(baseHex[2], d.b, d.coverage));
      colImg.data[i + 3] = 255;

      // Glossy clearcoat paint vs dry matte / wet glossy mud streaks
      const rByte = Math.round(mix(baseRByte, d.roughness, d.coverage));
      roughImg.data[i] = rByte;
      roughImg.data[i + 1] = rByte;
      roughImg.data[i + 2] = rByte;
      roughImg.data[i + 3] = 255;

      // Crevice AO: darker along rocker panel + mud splatter crust seams
      const aoVal = Math.max(0.32, Math.min(1, underAO * (1.0 - d.coverage * 0.24)));
      const aoByte = Math.round(aoVal * 255);
      aoImg.data[i] = aoByte;
      aoImg.data[i + 1] = aoByte;
      aoImg.data[i + 2] = aoByte;
      aoImg.data[i + 3] = 255;
    }
  }

  // Derive tangent-space normal map from mud crust thickness
  const strength = 2.6;
  const sampleH = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return heights[cy * w + cx];
  };
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const dX = (sampleH(px + 1, py) - sampleH(px - 1, py)) * 0.5;
      const dY = (sampleH(px, py + 1) - sampleH(px, py - 1)) * 0.5;
      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const i = (py * w + px) * 4;
      normImg.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      normImg.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normImg.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normImg.data[i + 3] = 255;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  normCtx.putImageData(normImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  const map = applySmoothFiltering(new THREE.CanvasTexture(colCanvas), maxAniso, true);
  const normalMap = applySmoothFiltering(new THREE.CanvasTexture(normCanvas), maxAniso, false);
  const roughnessMap = applySmoothFiltering(new THREE.CanvasTexture(roughCanvas), maxAniso, false);
  const aoMap = applySmoothFiltering(new THREE.CanvasTexture(aoCanvas), maxAniso, false);

  return { map, normalMap, roughnessMap, aoMap };
}

// Soft feathered alpha mask derived from the exact mud heightfield so planar puddle
// reflections fill only low wet hollows & tire ruts with smooth shoreline blending.
export function createPuddleMaskTexture(
  centerX: number,
  centerZ: number,
  width: number,
  depth: number,
  puddleLevel: number,
  size = 192,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let py = 0; py < size; py++) {
    // Canvas y=0 maps to UV v=1 -> north edge (centerZ - depth/2)
    const wz = centerZ - depth * 0.5 + (py / (size - 1)) * depth;
    const edgeZ = Math.min(wz - (centerZ - depth * 0.5), (centerZ + depth * 0.5) - wz);
    const fadeZ = smoothstep(0.0, 0.9, edgeZ);
    for (let px = 0; px < size; px++) {
      const wx = centerX - width * 0.5 + (px / (size - 1)) * width;
      const edgeX = Math.min(wx - (centerX - width * 0.5), (centerX + width * 0.5) - wx);
      const fadeX = smoothstep(0.0, 0.9, edgeX);

      const h = groundHeightAt(wx, wz);
      const waterDepth = puddleLevel - h;
      const shore = smoothstep(-0.015, 0.055, waterDepth);
      const alpha = shore * fadeX * fadeZ;
      const byte = Math.round(Math.max(0, Math.min(1, alpha)) * 255);

      const i = (py * size + px) * 4;
      img.data[i] = byte;
      img.data[i + 1] = byte;
      img.data[i + 2] = byte;
      img.data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Soft radial glow sprite texture for pendant halos, fire sparks, pot steam & dust motes
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 250, 232, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 224, 152, 0.58)');
  grad.addColorStop(0.62, 'rgba(255, 190, 96, 0.16)');
  grad.addColorStop(1, 'rgba(255, 170, 70, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Smooth vertical fade texture for soft volumetric pendant light cones & headlight beams
export function createLightConeTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 232, 168, 0.42)');
  grad.addColorStop(0.35, 'rgba(255, 214, 138, 0.18)');
  grad.addColorStop(0.75, 'rgba(255, 198, 110, 0.05)');
  grad.addColorStop(1, 'rgba(255, 185, 95, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Starry twilight-to-midnight sky texture for the outdoor dome (Ultra HD 2048x1024, reflected in puddles!)
export function createNightSkyTexture(maxAniso = 8): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#070d1c');
  grad.addColorStop(0.36, '#131f36');
  grad.addColorStop(0.55, '#27222f');
  grad.addColorStop(0.72, '#2a1c14');
  grad.addColorStop(1, '#160e09');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Faint Milky Way dust band arcing across upper night sky
  ctx.save();
  ctx.translate(w * 0.48, h * 0.24);
  ctx.rotate(-0.18);
  const mw = ctx.createRadialGradient(0, 0, 12, 0, 0, w * 0.42);
  mw.addColorStop(0, 'rgba(165, 186, 224, 0.11)');
  mw.addColorStop(0.45, 'rgba(120, 142, 188, 0.05)');
  mw.addColorStop(1, 'rgba(80, 96, 140, 0)');
  ctx.fillStyle = mw;
  ctx.scale(1, 0.24);
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Soft layered moonlight cloud wisps
  for (let i = 0; i < 32; i++) {
    const cx = Math.random() * w;
    const cy = h * (0.12 + Math.random() * 0.36);
    const rx = 140 + Math.random() * 240;
    const ry = 22 + Math.random() * 38;
    const cg = ctx.createRadialGradient(cx, cy, 6, cx, cy, rx);
    cg.addColorStop(0, 'rgba(138, 162, 200, 0.085)');
    cg.addColorStop(1, 'rgba(138, 162, 200, 0)');
    ctx.fillStyle = cg;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp pinpoint stars with natural color temperature variation
  for (let i = 0; i < 560; i++) {
    const sx = Math.random() * w;
    const sy = Math.random() * h * 0.5;
    const r = 0.65 + Math.pow(Math.random(), 2.2) * 2.2;
    const a = 0.35 + Math.random() * 0.65;
    const tint =
      Math.random() > 0.78
        ? `rgba(255,228,180,${a})`
        : Math.random() > 0.4
          ? `rgba(218,236,255,${a})`
          : `rgba(255,252,245,${a})`;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return applySmoothFiltering(new THREE.CanvasTexture(c), maxAniso, true);
}

// Procedural lunar surface texture with soft maria seas & craters for the harvest moon
export function createMoonSurfaceTexture(maxAniso = 8): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(size * 0.42, size * 0.42, 16, size * 0.5, size * 0.5, size * 0.55);
  g.addColorStop(0, '#fff8e2');
  g.addColorStop(0.65, '#f6e3b8');
  g.addColorStop(1, '#dfc692');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Broad lunar maria patches
  for (let i = 0; i < 16; i++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const r = 24 + Math.random() * 72;
    const mg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    mg.addColorStop(0, 'rgba(170, 146, 112, 0.24)');
    mg.addColorStop(1, 'rgba(170, 146, 112, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp subtle craters
  for (let i = 0; i < 42; i++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const r = 4 + Math.random() * 18;
    ctx.strokeStyle = 'rgba(255, 250, 236, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(148, 126, 94, 0.22)';
    ctx.beginPath();
    ctx.arc(cx + 1, cy + 1, r * 0.86, 0, Math.PI * 2);
    ctx.fill();
  }

  return applySmoothFiltering(new THREE.CanvasTexture(c), maxAniso, true);
}

// === HD FURNITURE, MARBLE, HEARTH STONE, BRUSHED STEEL, CRATE, FABRIC & FUR TEXTURES ===

export function createFurnitureWoodTextures(
  maxAniso: number,
  baseRGB: [number, number, number] = [92, 54, 30],
  size = 512,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  const sc = size / 512;
  ctx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(138,138,138)';
  rctx.fillRect(0, 0, size, size);

  // Subtle multi-frequency wood growth fibers
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * size;
    const dark = Math.random() > 0.34;
    const alpha = 0.05 + Math.random() * 0.14;
    const r = dark ? Math.max(0, baseRGB[0] - 42) : Math.min(255, baseRGB[0] + 34);
    const g = dark ? Math.max(0, baseRGB[1] - 28) : Math.min(255, baseRGB[1] + 24);
    const bl = dark ? Math.max(0, baseRGB[2] - 18) : Math.min(255, baseRGB[2] + 16);
    const wave = (Math.random() - 0.5) * 14 * sc;
    ctx.strokeStyle = `rgba(${r},${g},${bl},${alpha})`;
    ctx.lineWidth = (0.8 + Math.random() * 2.2) * sc;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave * 0.8, size, y);
    ctx.stroke();

    bctx.strokeStyle = dark ? 'rgba(84,84,84,0.28)' : 'rgba(176,176,176,0.24)';
    bctx.lineWidth = (0.8 + Math.random() * 1.4) * sc;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave * 0.8, size, y);
    bctx.stroke();

    rctx.strokeStyle = dark ? 'rgba(168,168,168,0.22)' : 'rgba(112,112,112,0.18)';
    rctx.lineWidth = Math.max(1, 1.2 * sc);
    rctx.beginPath();
    rctx.moveTo(0, y);
    rctx.lineTo(size, y);
    rctx.stroke();
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(b, 2.8, maxAniso, 1, 1),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 1, 1),
  };
}

export function createMarbleTextures(maxAniso: number, size = 512): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  const sc = size / 512;
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#eee7da');
  g.addColorStop(0.5, '#e2d8c6');
  g.addColorStop(1, '#eae1d2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = 'rgb(200,200,200)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(42,42,42)';
  rctx.fillRect(0, 0, size, size);

  // Clouded mineral mottling
  for (let i = 0; i < 24; i++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const r = (28 + Math.random() * 80) * sc;
    const mg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    mg.addColorStop(0, 'rgba(176, 165, 148, 0.16)');
    mg.addColorStop(1, 'rgba(176, 165, 148, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Organic meandering marble veins (grey & warm gold)
  for (let v = 0; v < 18; v++) {
    const gold = v % 4 === 0;
    ctx.strokeStyle = gold
      ? `rgba(176, 146, 98, ${0.18 + Math.random() * 0.22})`
      : `rgba(116, 112, 108, ${0.14 + Math.random() * 0.24})`;
    ctx.lineWidth = (0.9 + Math.random() * 2.6) * sc;
    let px = Math.random() * size;
    let py = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 8; s++) {
      px += (Math.random() - 0.15) * 90 * sc;
      py += (Math.random() - 0.5) * 70 * sc;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    bctx.strokeStyle = 'rgba(165,165,165,0.45)';
    bctx.lineWidth = 1.4 * sc;
    bctx.stroke();

    rctx.strokeStyle = 'rgba(84,84,84,0.45)';
    rctx.lineWidth = 2.0 * sc;
    rctx.stroke();
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(b, 1.8, maxAniso, 1, 1),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 1, 1),
  };
}

export function createBrickStoneTextures(maxAniso: number, size = 512): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  const sc = size / 512;
  ctx.fillStyle = '#474038';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(28,28,28)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(244,244,244)';
  rctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rh = size / rows;
  for (let row = 0; row < rows; row++) {
    const cols = 4;
    const cw = size / cols;
    const off = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off + 4 * sc;
      const y = row * rh + 4 * sc;
      const w = cw - 8 * sc;
      const h = rh - 8 * sc;
      const seed = (row * 17 + col * 31) & 31;
      const warm = seed > 20;
      const base = 104 + seed;
      ctx.fillStyle = warm
        ? `rgb(${base + 22},${base + 6},${base - 12})`
        : `rgb(${base + 4},${base},${base - 6})`;
      ctx.fillRect(x, y, w, h);

      // Chiseled stone face relief + soot specks
      const bh = 165 + (seed * 2);
      bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
      bctx.fillRect(x, y, w, h);
      rctx.fillStyle = `rgb(${180 + (seed & 31)},${180 + (seed & 31)},${180 + (seed & 31)})`;
      rctx.fillRect(x, y, w, h);

      for (let p = 0; p < 16; p++) {
        const px = x + Math.random() * w;
        const py = y + Math.random() * h;
        const ps = (2 + Math.random() * 4) * sc;
        ctx.fillStyle = p % 2 === 0 ? 'rgba(24,18,14,0.16)' : 'rgba(240,226,205,0.1)';
        ctx.fillRect(px, py, ps, ps);
        bctx.fillStyle = p % 2 === 0 ? 'rgba(95,95,95,0.4)' : 'rgba(215,215,215,0.35)';
        bctx.fillRect(px, py, ps, ps);
      }
    }
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1.5, 1.5),
    normalMap: heightCanvasToNormalTexture(b, 4.8, maxAniso, 1.5, 1.5),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 1.5, 1.5),
  };
}

export function createBrushedMetalTextures(
  maxAniso: number,
  baseRGB: [number, number, number] = [184, 194, 202],
  size = 512,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  ctx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(52,52,52)';
  rctx.fillRect(0, 0, size, size);

  // Fine directional brushed machining grooves
  for (let i = 0; i < size; i++) {
    const delta = (Math.random() - 0.5) * 26;
    const r = Math.max(0, Math.min(255, Math.round(baseRGB[0] + delta)));
    const g = Math.max(0, Math.min(255, Math.round(baseRGB[1] + delta)));
    const bl = Math.max(0, Math.min(255, Math.round(baseRGB[2] + delta)));
    ctx.fillStyle = `rgba(${r},${g},${bl},0.42)`;
    ctx.fillRect(0, i, size, 1);

    const bv = Math.round(128 + delta * 1.4);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, i, size, 1);

    const rv = Math.round(42 + Math.random() * 38);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, i, size, 1);
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(b, 1.5, maxAniso, 1, 1),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 1, 1),
  };
}

export function createCrateTextures(maxAniso: number, size = 512): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const sc = size / 512;
  ctx.fillStyle = '#8b5d32';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(120,120,120)';
  bctx.fillRect(0, 0, size, size);

  // Horizontal pine slats
  const slats = 5;
  const sh = size / slats;
  for (let i = 0; i < slats; i++) {
    const shade = (i % 2 === 0 ? 12 : -8);
    ctx.fillStyle = `rgb(${158 + shade},${112 + shade},${62 + Math.round(shade * 0.5)})`;
    ctx.fillRect(0, i * sh + 3 * sc, size, sh - 6 * sc);
    bctx.fillStyle = 'rgb(155,155,155)';
    bctx.fillRect(0, i * sh + 3 * sc, size, sh - 6 * sc);
    ctx.fillStyle = 'rgba(32,18,8,0.55)';
    ctx.fillRect(0, i * sh, size, 4 * sc);
    bctx.fillStyle = 'rgb(30,30,30)';
    bctx.fillRect(0, i * sh, size, 5 * sc);
  }

  // Outer pine frame + diagonal cross brace
  const frame = 44 * sc;
  ctx.strokeStyle = '#734a24';
  ctx.lineWidth = frame;
  ctx.strokeRect(frame * 0.5, frame * 0.5, size - frame, size - frame);

  ctx.beginPath();
  ctx.moveTo(frame * 0.8, size - frame * 0.8);
  ctx.lineTo(size - frame * 0.8, frame * 0.8);
  ctx.lineWidth = 38 * sc;
  ctx.strokeStyle = '#7e532b';
  ctx.stroke();

  bctx.strokeStyle = 'rgb(215,215,215)';
  bctx.lineWidth = frame;
  bctx.strokeRect(frame * 0.5, frame * 0.5, size - frame, size - frame);
  bctx.beginPath();
  bctx.moveTo(frame * 0.8, size - frame * 0.8);
  bctx.lineTo(size - frame * 0.8, frame * 0.8);
  bctx.lineWidth = 38 * sc;
  bctx.stroke();

  // Iron corner nails
  const nails: Array<[number, number]> = [
    [22 * sc, 22 * sc], [size - 22 * sc, 22 * sc],
    [22 * sc, size - 22 * sc], [size - 22 * sc, size - 22 * sc],
  ];
  nails.forEach(([nx, ny]) => {
    ctx.fillStyle = '#2d2622';
    ctx.beginPath();
    ctx.arc(nx, ny, 7 * sc, 0, Math.PI * 2);
    ctx.fill();
  });

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(b, 3.6, maxAniso, 1, 1),
  };
}

export function createTableclothTextures(maxAniso: number, size = 512): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);

  // Subtle woven linen gingham check + fine cross-threads
  const step = size / 8;
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(182, 74, 58, 0.14)';
      ctx.fillRect(i * step, 0, step, size);
      ctx.fillRect(0, i * step, size, step);
    }
  }
  for (let p = 0; p < size; p += 4) {
    bctx.fillStyle = p % 8 === 0 ? 'rgba(155,155,155,0.4)' : 'rgba(105,105,105,0.4)';
    bctx.fillRect(0, p, size, 1);
    bctx.fillRect(p, 0, 1, size);
  }

  return {
    map: applyTextureDefaults(new THREE.CanvasTexture(c), maxAniso, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(b, 1.8, maxAniso, 1, 1),
  };
}

export function createFurTextures(maxAniso: number, size = 256): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  bctx.fillStyle = 'rgb(120,120,120)';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(218,218,218)';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 6 + Math.random() * 14;
    const light = Math.random() > 0.45;
    bctx.strokeStyle = light ? 'rgba(205,205,205,0.42)' : 'rgba(60,60,60,0.42)';
    bctx.lineWidth = 1.1;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + (Math.random() - 0.5) * 3, y + len);
    bctx.stroke();

    rctx.strokeStyle = light ? 'rgba(182,182,182,0.35)' : 'rgba(242,242,242,0.35)';
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x, y + len);
    rctx.stroke();
  }

  return {
    bumpMap: applyTextureDefaults(new THREE.CanvasTexture(b), maxAniso, false, 2, 2),
    roughnessMap: applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAniso, false, 2, 2),
  };
}
