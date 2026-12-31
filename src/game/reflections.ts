import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export interface GuardedReflector {
  reflector: Reflector;
  anchor: THREE.Vector3;
  maxDistance: number;
}

// Animated planar reflection shader for Muddy Yard rain puddles:
// - Samples feathered heightfield puddle mask so shorelines blend organically into mud
// - Subtle two-layer scrolling ripple distortion in world XZ space
// - Physical Fresnel blending (murky brown mud tint straight down, crisp mirror at grazing angles)
// - Subtle warm-cool rim sheen so headlights, car silhouette, fence, and moon pop clearly
export const PuddleReflectorShader = {
  name: 'PuddleReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    tMask: { value: null },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProjUv;
    varying vec2 vUv;
    varying vec3 vWorldPos;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = uv;
      vProjUv = textureMatrix * vec4( position, 1.0 );
      vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
      vWorldPos = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tMask;
    uniform float uTime;

    varying vec4 vProjUv;
    varying vec2 vUv;
    varying vec3 vWorldPos;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>

      float mask = texture2D( tMask, vUv ).r;
      if ( mask < 0.012 ) discard;

      // Combine directional breeze waves + 4 staggered expanding raindrop ripple rings
      vec2 p = vWorldPos.xz;
      float h = 0.0;
      float eps = 0.06;

      // Helper evaluated via inline macro for crisp analytical wave normals
      #define WAVE_H(q) ( \
        sin( (q).x * 2.9 + (q).y * 1.7 + uTime * 1.45 ) * 0.34 + \
        cos( (q).x * 2.1 - (q).y * 3.3 - uTime * 1.15 ) * 0.28 + \
        sin( (q).x * 6.2 - (q).y * 4.8 + uTime * 2.1 ) * 0.14 + \
        sin( length( (q) - vec2( 9.8, -14.1 ) ) * 9.5 - uTime * 4.6 ) * exp( -length( (q) - vec2( 9.8, -14.1 ) ) * 0.82 ) * ( 0.5 + 0.5 * sin( uTime * 1.1 ) ) * 0.55 + \
        sin( length( (q) - vec2( 7.6, -16.8 ) ) * 10.5 - ( uTime + 1.7 ) * 4.8 ) * exp( -length( (q) - vec2( 7.6, -16.8 ) ) * 0.9 ) * ( 0.5 + 0.5 * sin( uTime * 0.95 + 1.9 ) ) * 0.48 + \
        sin( length( (q) - vec2( 12.2, -15.4 ) ) * 9.0 - ( uTime + 3.1 ) * 4.4 ) * exp( -length( (q) - vec2( 12.2, -15.4 ) ) * 0.85 ) * ( 0.5 + 0.5 * sin( uTime * 1.2 + 3.4 ) ) * 0.48 + \
        sin( length( (q) - vec2( 8.9, -18.5 ) ) * 11.0 - ( uTime + 4.3 ) * 5.0 ) * exp( -length( (q) - vec2( 8.9, -18.5 ) ) * 0.95 ) * ( 0.5 + 0.5 * sin( uTime * 0.88 + 4.7 ) ) * 0.42 \
      )

      h = WAVE_H( p );
      float hx = WAVE_H( p + vec2( eps, 0.0 ) );
      float hz = WAVE_H( p + vec2( 0.0, eps ) );
      #undef WAVE_H

      vec2 grad = vec2( hx - h, hz - h ) / eps;
      vec2 ripple = grad * 0.0028 * mask;

      vec4 projUv = vProjUv;
      projUv.xy += ripple * projUv.w;
      vec3 refl = texture2DProj( tDiffuse, projUv ).rgb;

      // Physically crisp water normal + Schlick Fresnel (F0 = 0.02 for clear rainwater)
      vec3 N = normalize( vec3( -grad.x * 0.085 * mask, 1.0, -grad.y * 0.085 * mask ) );
      vec3 V = normalize( cameraPosition - vWorldPos );
      float ndv = clamp( dot( N, V ), 0.0, 1.0 );
      float fresnel = 0.025 + 0.975 * pow( 1.0 - ndv, 4.0 );
      float reflStrength = mix( 0.36, 0.98, fresnel );

      // Depth-based rainwater absorption: wet dark mud rim -> deep cool-slate puddle interior
      vec3 shallowMud = color * 0.58;
      vec3 deepWater = vec3( 0.045, 0.068, 0.09 );
      vec3 waterBody = mix( shallowMud, deepWater, smoothstep( 0.15, 0.9, mask ) );

      // Subtle animated micro-caustic shimmer in shallow sunlit/lamp-lit puddle bands
      float caustic = pow( 0.5 + 0.5 * sin( p.x * 5.2 + h * 2.1 + uTime * 1.4 ), 6.0 ) * ( 1.0 - smoothstep( 0.3, 0.95, mask ) );
      waterBody += vec3( 0.18, 0.22, 0.2 ) * caustic * 0.16;

      vec3 finalCol = mix( waterBody, refl * 1.18, reflStrength );

      // Triple realistic specular glints: cool harvest moon + car headlights + warm porch lantern
      vec3 Hmoon = normalize( normalize( vec3( 0.25, 0.72, -0.65 ) ) + V );
      float moonSpec = pow( max( dot( N, Hmoon ), 0.0 ), 192.0 );
      vec3 Hhead = normalize( normalize( vec3( -0.35, 0.42, 0.84 ) ) + V );
      float headSpec = pow( max( dot( N, Hhead ), 0.0 ), 96.0 );
      vec3 Hporch = normalize( normalize( vec3( 0.0, 0.58, -0.81 ) ) + V );
      float porchSpec = pow( max( dot( N, Hporch ), 0.0 ), 72.0 );
      finalCol += vec3( 0.86, 0.94, 1.0 ) * moonSpec * 0.72 * mask;
      finalCol += vec3( 1.0, 0.86, 0.6 ) * headSpec * 0.46 * mask;
      finalCol += vec3( 1.0, 0.76, 0.42 ) * porchSpec * 0.28 * mask;

      // Soft feathered shoreline edge blending seamlessly into damp mud
      float alpha = smoothstep( 0.012, 0.32, mask ) * mix( 0.72, 0.98, fresnel );
      gl_FragColor = vec4( finalCol, alpha );

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

// Crisp silver-glass planar mirror shader for the Toilet bathroom mirror:
// Subtle edge patina/moisture vignette so it reads as authentic aged house glass.
export const MirrorReflectorShader = {
  name: 'MirrorReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProjUv;
    varying vec2 vUv;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = uv;
      vProjUv = textureMatrix * vec4( position, 1.0 );
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vProjUv;
    varying vec2 vUv;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>

      vec3 refl = texture2DProj( tDiffuse, vProjUv ).rgb;

      // Subtle edge patina + delicate bottom mist tint matching crisp silvered bathroom glass
      vec2 edgeDist = abs( vUv - 0.5 ) * 2.0;
      float frameVig = 1.0 - smoothstep( 0.76, 1.05, max( edgeDist.x, edgeDist.y ) ) * 0.18;
      float steam = smoothstep( 0.24, 0.0, vUv.y ) * 0.09;

      vec3 mirrorCol = refl * color * 1.06 * frameVig + vec3( 0.68, 0.78, 0.82 ) * steam;
      gl_FragColor = vec4( mirrorCol, 1.0 );

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

// Subtle glossy Fresnel planar reflection overlay for the checkered Toilet tile floor
export const WetTileReflectorShader = {
  name: 'WetTileReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProjUv;
    varying vec3 vWorldPos;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vProjUv = textureMatrix * vec4( position, 1.0 );
      vec4 wp = modelMatrix * vec4( position, 1.0 );
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vProjUv;
    varying vec3 vWorldPos;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>

      vec3 refl = texture2DProj( tDiffuse, vProjUv ).rgb;
      vec3 V = normalize( cameraPosition - vWorldPos );
      float fresnel = 0.05 + 0.95 * pow( 1.0 - clamp( V.y, 0.0, 1.0 ), 3.0 );

      // Subtle grout-line breakup matching the checkered 4x4 porcelain tile grid (repeat 2x2)
      vec2 grid = fract( vWorldPos.xz * 1.35 );
      float groutX = smoothstep( 0.0, 0.045, grid.x ) * smoothstep( 0.0, 0.045, 1.0 - grid.x );
      float groutZ = smoothstep( 0.0, 0.045, grid.y ) * smoothstep( 0.0, 0.045, 1.0 - grid.y );
      float tileMask = groutX * groutZ;

      float alpha = mix( 0.07, 0.38, fresnel ) * mix( 0.15, 1.0, tileMask );
      gl_FragColor = vec4( refl * color * 1.06, alpha );

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

// Subtle varnished hardwood Fresnel planar reflection overlay for the Restaurant & Bar floor:
// Breaks up reflection naturally across wood plank seams and stays subtle overhead so wood grain shines through.
export const WoodGlossReflectorShader = {
  name: 'WoodGlossReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProjUv;
    varying vec3 vWorldPos;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vProjUv = textureMatrix * vec4( position, 1.0 );
      vec4 wp = modelMatrix * vec4( position, 1.0 );
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vProjUv;
    varying vec3 vWorldPos;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>

      // Gentle plank-grain micro-warp so reflections feel like satin-varnished wood instead of glass
      float plankIdx = floor( vWorldPos.z * 2.15 );
      float plankVar = 0.78 + 0.22 * sin( plankIdx * 3.7 );
      float plankSeam = smoothstep( 0.0, 0.06, fract( vWorldPos.z * 2.15 ) ) * smoothstep( 0.0, 0.06, 1.0 - fract( vWorldPos.z * 2.15 ) );
      float grainWarp = sin( vWorldPos.x * 9.0 + plankIdx * 2.3 ) * 0.0022;

      vec4 projUv = vProjUv;
      projUv.x += grainWarp * projUv.w;
      vec3 refl = texture2DProj( tDiffuse, projUv ).rgb;

      vec3 V = normalize( cameraPosition - vWorldPos );
      float fresnel = 0.03 + 0.97 * pow( 1.0 - clamp( V.y, 0.0, 1.0 ), 3.4 );
      float alpha = mix( 0.04, 0.26, fresnel ) * plankVar * mix( 0.12, 1.0, plankSeam );

      gl_FragColor = vec4( refl * color, alpha );

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

// Wraps Reflector.onBeforeRender to prevent recursive reflection passes,
// hide sibling reflectors during each pass, and cull reflections when far away.
export function guardReflectors(items: GuardedReflector[]): void {
  let isRendering = false;
  const originals = items.map((it) => it.reflector.onBeforeRender);
  const allReflectors = items.map((it) => it.reflector);

  items.forEach((item, idx) => {
    const orig = originals[idx];
    const self = item.reflector;
    const anchor = item.anchor;
    const maxDistSq = item.maxDistance * item.maxDistance;

    self.onBeforeRender = function (
      renderer: THREE.WebGLRenderer,
      scene: THREE.Scene,
      camera: THREE.Camera,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      group: THREE.Group,
    ) {
      if (isRendering) return;
      const distSq = camera.position.distanceToSquared(anchor);
      if (distSq > maxDistSq) return;

      isRendering = true;
      const prevVis = allReflectors.map((r) => r.visible);
      for (let i = 0; i < allReflectors.length; i++) {
        if (allReflectors[i] !== self) {
          allReflectors[i].visible = false;
        }
      }
      try {
        orig.call(self, renderer, scene, camera, geometry, material, group);
      } finally {
        for (let i = 0; i < allReflectors.length; i++) {
          allReflectors[i].visible = prevVis[i];
        }
        isRendering = false;
      }
    };
  });
}
