import gsap from "gsap";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";

import { device } from "../classes/Device";
import { responsive } from "../classes/Responsive";
import { INTRO } from "../utils/reveal";
import type Fluid from "./Fluid";

// Hex colors used as-is. Set here, before any THREE.Color is built: in the
// canvas entry it ran after this module's imports, too late for the first
// applyConfig().
THREE.ColorManagement.enabled = false;

// Read from the theme, so the tower follows tailwind.css.
const theme = getComputedStyle(document.documentElement);
const token = (name: string) => theme.getPropertyValue(name).trim();

export const CONFIG = {
  model: "/models/tower_parts.glb",
  drawers: 8, // 2–20
  // colors (the "Site" theme of the lab): faces in light / shadow, outlines in line
  light: token("--color-white"),
  shadow: token("--color-blue"),
  line: token("--color-blue"), // outlines on the opaque tower
  lineOnly: token("--color-white"), // outlines on the lines-only tower
  // toon shading: key light direction (deg) and the 3 tone bands
  azimuth: -32.5,
  elevation: -0.5,
  threshold: 0.52,
  midThreshold: 0.77,
  midAmount: 0.04,
  softness: 0.01,
  edgeAngle: 15, // creases sharper than this get an outline — the bevels are split into small facets, 30 left gaps
  float: { amp: 0.016, speed: 1, tilt: 0.012 },
  // The intro, one of two:
  // - build: the drawers drop into place one after the other, bottom to top,
  //   already filled.
  // - sweep: the whole tower comes in as lines and fills along it, in the
  //   Lines ↔ Opaque direction, over `sweep` s.
  build: {
    mode: "sweep" as "build" | "sweep",
    duration: 1.4, // s, the whole stack (build); the turn and scale take 1.25×
    drop: 0.5, // how far above its place each drawer starts, in model units
    spread: 3, // how many drawers are moving at once: higher = smoother, less sequential
    turn: -25, // deg about its own axis at the start, back to 0
    scale: 0.9, // at the start, back to 1
    fade: 0.3, // s, opacity 0 → 1, from the start of the intro
    sweep: 2, // s, lines → opaque (sweep)
  },
  // Follows the cursor across the window, in deg at the window's edges.
  pointer: { yaw: 8, pitch: 4, smoothing: 4 },
  // Over the hero's scroll (0 → 1), it turns from rest to this, in deg on
  // its own axes: x tips it toward the viewer, y spins it, z leans it.
  scroll: { x: -18, y: 60, z: 12 },
  zoom: 1, // > 1 = bigger tower in the frame
  // where the iso camera stands (deg): azimuth around the tower, elevation above it
  view: { azimuth: 314, elevation: 28 },
  // Lines ↔ opaque
  transition: {
    mix: 1, // 0 = lines only, 1 = opaque — the whole tower
    mode: "sweep" as "sweep" | "fade", // sweep: fills along the tower; fade: whole tower
    direction: "down" as "up" | "down", // the sweep's: down = top → bottom
    softness: 0.04, // edge softness of the sweep front, in model units
    smoothing: 5, // higher = snappier; chained damping, so it eases in and out
    // solid: the visible edges only, the surface hides the rest even when
    // empty. transparent: plus the hidden edges, lighter — a wireframe of the
    // inside, fading where the surface is opaque.
    lineStyle: "solid" as "solid" | "transparent",
    ghostOpacity: 0.55, // the hidden edges' opacity in 'transparent'
    lineWidth: 1, // visible edges, in CSS px
    ghostWidth: 1, // hidden edges, in CSS px
  },
  // Fluid hover: the cursor leaves a trail of ink, and the tower shows its
  // lines — and its insides — where the ink is.
  fluid: {
    enabled: false,
    radius: 260, // of the stamped disc at full speed, in CSS px — the stain shows about half of it
    minRadius: 0.4, // × radius when the cursor barely moves
    speed: 900, // CSS px/s for a full stroke: slower = thinner and fainter, still = nothing
    decay: 0.94, // how much ink is left after a 60 fps frame: higher = longer trail
    advect: 1.2, // how far the ink is carried along the gesture
    velocityDecay: 0.93, // how long the carried ink keeps moving: higher = longer streaks
    wobble: 1, // how much the trail drifts and curls as it fades
    edge: 0.05, // softness of the revealed edge, 0 = sharp
    noise: 0.8, // how far the edge wanders from a circle: 0 = round
    noiseScale: 4, // size of the blobs: higher = smaller, busier
    xray: 1, // the hidden edges inside the stain, × ghostOpacity: 0 = none
    rim: 0.08, // the line around the stain, in ink: 0 = none
  },
};

// Iso view: the original camera sat on (1, 0.75, 1) — azimuth 45°,
// elevation 27.9° — looking at the tower.
// The canvas camera here looks straight down -z, so each tower takes the
// inverse of that orientation instead — identical under an orthographic
// projection.
const ISO = new THREE.Quaternion();

// A unit vector from azimuth / elevation in degrees.
const direction = (azimuth: number, elevation: number) => {
  const a = THREE.MathUtils.degToRad(azimuth);
  const e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(
    Math.cos(e) * Math.sin(a),
    Math.sin(e),
    Math.cos(e) * Math.cos(a),
  );
};

// Driven by CONFIG, shared by every tower's materials: the same uniform
// objects sit in each material, so applyConfig() reaches them all.
const shared = {
  uLight: { value: new THREE.Color() },
  uShadow: { value: new THREE.Color() },
  uDir: { value: new THREE.Vector3() },
  uT: { value: 0 },
  uMid: { value: 0 },
  uMidAmt: { value: 0 },
  uSoft: { value: 0 },
  uFillSoft: { value: 0 },
  uSweep: { value: 0 },
  uSweepDown: { value: 0 },
  uGhost: { value: 0 },
  uLineWidth: { value: 1 },
  uGhostWidth: { value: 1 },
  uLineOpaque: { value: new THREE.Color() },
  uLineEmpty: { value: new THREE.Color() },
  uEdge: { value: 0 },
  uRim: { value: 0 },
  uXray: { value: 0 },
  uGhostAll: { value: 0 },
  uDrawers: { value: 1 },
  uDrop: { value: 0 },
  uSpread: { value: 1 },
};

// The intro, in the vertex shaders: drawer i (0 = the bottom) moves once the
// build has reached it, `uSpread` drawers at a time, and eases down into
// place from `uDrop` above. vAppear fades it in over the start of its move.
const BUILD_GLSL = /* glsl */ `
  uniform float uBuild, uDrawers, uDrop, uSpread;
  varying float vAppear;

  float drawerIn(float i) {
    return clamp((uBuild * (uDrawers - 1.0 + uSpread) - i) / uSpread, 0.0, 1.0);
  }
  vec3 dropOf(float p) {
    float q = 1.0 - p;
    return vec3(0.0, q * q * q * uDrop, 0.0);
  }`;

// The fill of a fragment at model height y:
// x: how opaque. Fade: the same everywhere. Sweep: opaque on the side the
//    front has passed. Then emptied wherever the cursor's trail is, read in
//    screen space.
// y: how wet — inside the trail's stain.
// z: the rim, a line around the stain where the surface is opaque.
const FILL_GLSL = /* glsl */ `
  uniform float uSweep, uSweepDown, uFill, uFillY, uFillSoft, uEdge, uRim, uOpacity;
  uniform sampler2D uTrail;
  uniform vec2 uResolution;
  uniform float uTime, uNoise, uNoiseScale;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  // Three octaves, each sliding its own way: the field boils, it does not scroll.
  float fbm(vec2 p) {
    return 0.5 * vnoise(p + vec2(uTime * 0.21, uTime * 0.13))
         + 0.3 * vnoise(p * 2.1 - vec2(uTime * 0.17, -uTime * 0.29))
         + 0.2 * vnoise(p * 4.3 + vec2(-uTime * 0.37, uTime * 0.23));
  }

  vec3 fillState(float y) {
    // Sweep: opaque on the side the front has passed — below it going up,
    // above it going down.
    float above = smoothstep(uFillY - uFillSoft, uFillY + uFillSoft, y);
    float base = uSweep > 0.5
      ? (uSweepDown > 0.5 ? above : 1.0 - above)
      : uFill;
    vec2 uv = gl_FragCoord.xy / uResolution;
    float ink = texture2D(uTrail, uv).r;
    // The noise moves the threshold the ink has to reach: the edge of the
    // stain bulges and pinches instead of following the disc.
    vec2 p = gl_FragCoord.xy / uResolution.y * uNoiseScale;
    float threshold = 0.5 + (fbm(p) - 0.5) * uNoise;
    float wet = smoothstep(threshold - uEdge, threshold + uEdge, ink);
    // Where the ink crosses the threshold; none where there is no ink.
    float rim = uRim > 0.0
      ? (1.0 - smoothstep(0.0, uRim, abs(ink - threshold))) * smoothstep(0.0, 0.05, ink)
      : 0.0;
    return vec3(base * (1.0 - wet), wet, rim * base);
  }`;

// Per tower (the transition) and per canvas (the trail).
type Fill = {
  uBuild: { value: number };
  uOpacity: { value: number };
  uFill: { value: number };
  uFillY: { value: number };
} & Fluid["uniforms"];

// The surface keeps writing depth even when empty, so it still hides the
// edges behind it.
const createSurface = (fill: Fill) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    polygonOffset: true, // outlines sit on top
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    uniforms: { ...shared, ...fill },
    vertexShader: /* glsl */ `
      attribute float aDrawer;
      ${BUILD_GLSL}
      varying vec3 vN; varying float vY;
      void main() {
        float p = drawerIn(aDrawer);
        vAppear = smoothstep(0.0, 0.4, p);
        vY = position.y;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + dropOf(p), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight, uShadow, uDir, uLineOpaque; uniform float uT, uMid, uMidAmt, uSoft;
      ${FILL_GLSL}
      varying vec3 vN; varying float vY, vAppear;
      void main() {
        // A drawer that has not come in yet writes no depth either.
        if (vAppear <= 0.0) discard;
        vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        float l = dot(N, normalize(uDir)) * 0.5 + 0.5;
        float t = smoothstep(uT - uSoft, uT + uSoft, l), h = smoothstep(uMid - uSoft, uMid + uSoft, l);
        vec3 mid = mix(uLight, uShadow, uMidAmt);
        vec3 shade = mix(uShadow, mix(mid, uLight, h), t);
        // The rim in the outline's colour: the stain reads as a cut.
        vec3 f = fillState(vY);
        gl_FragColor = vec4(mix(shade, uLineOpaque, f.z), max(f.x, f.z) * vAppear * uOpacity);
      }`,
  });

// Real-width lines: WebGL's own are one device pixel, half a CSS pixel on a
// retina screen. LineMaterial's shader gets the same fill as the surface:
// vY is the model height of the segment end being drawn.
// hidden: the edges behind the surface, faded out where it is opaque.
const createLines = (fill: Fill, hidden: boolean) => {
  const material = new LineMaterial({
    transparent: true,
    depthWrite: false,
    depthFunc: hidden ? THREE.GreaterDepth : THREE.LessEqualDepth,
  });
  // The same uniform objects, so CONFIG and the canvas reach every tower.
  Object.assign(material.uniforms, shared, fill, {
    linewidth: hidden ? shared.uGhostWidth : shared.uLineWidth,
  });

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float instanceDrawer;
        varying float vY;
        ${BUILD_GLSL}`,
      )
      .replace(
        "vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );",
        `float buildP = drawerIn(instanceDrawer);
        vAppear = smoothstep(0.0, 0.4, buildP);
        vec4 start = modelViewMatrix * vec4( instanceStart + dropOf(buildP), 1.0 );`,
      )
      .replace(
        "vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );",
        "vec4 end = modelViewMatrix * vec4( instanceEnd + dropOf(buildP), 1.0 );",
      )
      .replace(
        "#include <logdepthbuf_vertex>",
        "vY = (position.y < 0.5) ? instanceStart.y : instanceEnd.y;\n#include <logdepthbuf_vertex>",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "uniform float linewidth;",
        `uniform float linewidth;
        uniform vec3 uLineOpaque, uLineEmpty; uniform float uGhost, uGhostAll, uXray;
        ${FILL_GLSL}
        varying float vY, vAppear;`,
      )
      .replace(
        "gl_FragColor = vec4( diffuseColor.rgb, alpha );",
        hidden
          ? // Everywhere in 'transparent', else only inside the stain: an
            // x-ray of the insides where the cursor has been.
            `vec3 f = fillState(vY);
             float show = max(uGhostAll, f.y * uXray);
             gl_FragColor = vec4(mix(uLineEmpty, uLineOpaque, f.x), alpha * uGhost * (1.0 - f.x) * show * vAppear * uOpacity);`
          : `gl_FragColor = vec4(mix(uLineEmpty, uLineOpaque, fillState(vY).x), alpha * vAppear * uOpacity);`,
      );
  };
  // Both variants share one program cache key otherwise.
  material.customProgramCacheKey = () =>
    hidden ? "tower-hidden" : "tower-edges";

  return material;
};

/**
 * Pushes CONFIG into the view and the materials. Runs once here, and again
 * whenever the dev GUI changes a value.
 */
export function applyConfig() {
  const eye = new THREE.Camera();
  eye.position.copy(direction(CONFIG.view.azimuth, CONFIG.view.elevation));
  eye.lookAt(0, 0, 0);
  ISO.copy(eye.quaternion).invert();

  const u = shared;
  u.uLight.value.set(CONFIG.light);
  u.uShadow.value.set(CONFIG.shadow);
  // In the tower's frame, then turned with it: normals reach the shader
  // through modelMatrix, which now carries the iso rotation.
  u.uDir.value
    .copy(direction(CONFIG.azimuth, CONFIG.elevation))
    .applyQuaternion(ISO);
  u.uT.value = CONFIG.threshold;
  u.uMid.value = CONFIG.midThreshold;
  u.uMidAmt.value = CONFIG.midAmount;
  u.uSoft.value = CONFIG.softness;

  const { mode, softness, ghostOpacity, lineWidth, ghostWidth } =
    CONFIG.transition;
  u.uLineWidth.value = lineWidth;
  u.uGhostWidth.value = ghostWidth;
  u.uSweep.value = mode === "sweep" ? 1 : 0;
  u.uSweepDown.value = CONFIG.transition.direction === "down" ? 1 : 0;
  u.uFillSoft.value = softness;
  u.uGhost.value = ghostOpacity;

  u.uLineOpaque.value.set(CONFIG.line);
  u.uLineEmpty.value.set(CONFIG.lineOnly);
  u.uEdge.value = Math.max(0.001, CONFIG.fluid.edge);
  u.uRim.value = CONFIG.fluid.rim;
  u.uXray.value = CONFIG.fluid.enabled ? Math.min(1, CONFIG.fluid.xray) : 0;
  u.uGhostAll.value = CONFIG.transition.lineStyle === "transparent" ? 1 : 0;

  u.uDrop.value = CONFIG.build.drop;
  u.uSpread.value = Math.max(0.01, CONFIG.build.spread);
}

applyConfig();

type Model = {
  geometry: THREE.BufferGeometry;
  lines: LineSegmentsGeometry;
  height: number;
  drawers: number;
};

let model: Promise<Model> | null = null;

// Loaded and stacked once, shared by every tower on the page — and awaited by
// the Preloader, which gets this same promise.
export function loadModel() {
  model ??= (async () => {
    const draco = new DRACOLoader().setDecoderPath(
      "https://www.gstatic.com/draco/versioned/decoders/1.5.7/",
    );
    const gltf = await new GLTFLoader()
      .setDRACOLoader(draco)
      .loadAsync(CONFIG.model);
    draco.dispose();

    const parts: Record<string, THREE.Mesh> = {};
    gltf.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) parts[o.name] = o as THREE.Mesh;
    });

    // Stack Bottom + (drawers - 2) Modules + Top into one geometry.
    const { Bottom, Module, Top } = parts;
    const n = THREE.MathUtils.clamp(Math.round(CONFIG.drawers), 2, 20);
    const base = Bottom.userData.cutHi;
    const lo = Module.userData.cutLo;
    const pitch = Module.userData.cutHi - lo;
    // Each piece tagged with its drawer's index, 0 at the bottom, for the
    // intro: one geometry, but every drawer moves on its own.
    const tag = (geo: THREE.BufferGeometry, drawer: number) => {
      const count = geo.attributes.position.count;
      const attribute = new Float32Array(count).fill(drawer);
      return geo.setAttribute(
        "aDrawer",
        new THREE.BufferAttribute(attribute, 1),
      );
    };
    const geos = [tag(Bottom.geometry.clone(), 0)];
    const seams = [base];

    for (let i = 0; i < n - 2; i++) {
      geos.push(
        tag(
          Module.geometry.clone().translate(0, base + i * pitch - lo, 0),
          i + 1,
        ),
      );
      seams.push(base + (i + 1) * pitch);
    }
    geos.push(
      tag(
        Top.geometry
          .clone()
          .translate(0, base + (n - 2) * pitch - Top.userData.cutLo, 0),
        n - 1,
      ),
    );

    const geometry = mergeGeometries(geos, false);
    geometry.computeBoundingBox();

    // Outlines, minus the open edges where the stacked pieces meet.
    const eg = new THREE.EdgesGeometry(geometry, CONFIG.edgeAngle);
    const src = eg.attributes.position.array as Float32Array;
    const keep: number[] = [];
    const drawerOf: number[] = [];
    const onSeam = (y: number) => seams.some((s) => Math.abs(y - s) < 2e-3);

    for (let i = 0; i < src.length; i += 6) {
      if (!(onSeam(src[i + 1]) && onSeam(src[i + 4]))) {
        keep.push(...src.subarray(i, i + 6));
        // An edge never crosses a seam, so its middle is inside its drawer:
        // the drawer is how many seams lie below it.
        const middle = (src[i + 1] + src[i + 4]) / 2;
        drawerOf.push(seams.filter((s) => s < middle).length);
      }
    }
    eg.dispose();

    const lines = new LineSegmentsGeometry().setPositions(keep);
    lines.setAttribute(
      "instanceDrawer",
      new THREE.InstancedBufferAttribute(new Float32Array(drawerOf), 1),
    );

    return { geometry, lines, height: geometry.boundingBox!.max.y, drawers: n };
  })();

  return model;
}

/**
 * One tower, drawn on its host's canvas over the box of its placeholder
 * element: the element owns the layout, the canvas only follows it.
 */
export default class Tower {
  element: HTMLElement;

  group = new THREE.Group(); // placed and scaled on the element's box
  iso = new THREE.Group(); // turned to the iso view
  turn = new THREE.Group(); // about its own axis: the intro and the scroll
  offset = new THREE.Group(); // recentres on the tower's middle
  rig = new THREE.Group(); // what floats

  height = 1.9;

  fill: Fill;
  hidden: LineSegments2 | null = null;
  // 0 = lines only, 1 = opaque. `eased` chases the target, `mix` chases
  // `eased`: two damped steps give a soft start and a soft stop, and a
  // reversal halfway stays smooth. Lines only until the intro fills it.
  eased = 0;
  mix = 0;
  isFilled = false;
  // The intro's sweep tweens `mix` itself: the damping stands aside.
  isSweeping = false;

  // Where the intro starts; reveal() brings both back to rest.
  intro = {
    turn: THREE.MathUtils.degToRad(CONFIG.build.turn),
    scale: CONFIG.build.scale,
  };
  // The cursor, -1 → 1 across the window, damped.
  tilt = new THREE.Vector2();
  // The hero's scroll progress, 0 → 1.
  scroll = 0;

  constructor({
    element,
    scene,
    fluid,
  }: {
    element: HTMLElement;
    scene: THREE.Scene;
    fluid: Fluid["uniforms"];
  }) {
    this.element = element;
    // Its own transition, its canvas's trail.
    this.fill = {
      uBuild: { value: 0 },
      uOpacity: { value: 0 },
      uFill: { value: 0 },
      uFillY: { value: 0 },
      ...fluid,
    };

    this.group.add(this.iso);
    this.iso.add(this.turn);
    this.turn.add(this.offset);
    this.offset.add(this.rig);

    this.group.visible = false;
    scene.add(this.group);

    loadModel()
      .then(({ geometry, lines, height, drawers }) => {
        this.height = height;
        shared.uDrawers.value = drawers;
        this.offset.position.y = -height / 2;
        // Surface first (depth), then the edges in front, then the edges
        // behind, tested against that depth.
        const mesh = new THREE.Mesh(geometry, createSurface(this.fill));
        const edges = new LineSegments2(lines, createLines(this.fill, false));
        this.hidden = new LineSegments2(lines, createLines(this.fill, true));
        mesh.renderOrder = 0;
        edges.renderOrder = 1;
        this.hidden.renderOrder = 2;
        this.rig.add(mesh, edges, this.hidden);
      })
      .catch((error) => console.error("[Tower]", error));

    window.addEventListener("hero:progress", this.onProgress);
  }

  /**
   * Animations.
   */
  // Turns and grows to rest, while it comes in as CONFIG.build.mode says.
  reveal() {
    const s = device.reducedMotion ? 0 : 1;
    const { mode, duration } = CONFIG.build;
    const isBuild = mode === "build";

    // Build: opaque from the start. Sweep: from lines, the fill starting
    // with the tower's slot in the page's reveal.
    const full = CONFIG.transition.mix;
    this.eased = this.mix = isBuild ? full : 0;
    this.isFilled = true;
    this.isSweeping = !isBuild;

    // From-values render at once: the tower waits at its start, not at rest.
    return gsap
      .timeline({ delay: INTRO.tower * s })
      .to(
        this,
        {
          mix: full,
          eased: full,
          duration: (isBuild ? 0 : CONFIG.build.sweep) * s,
          ease: "power2.inOut",
          onComplete: () => {
            this.isSweeping = false;
          },
        },
        0,
      )
      .fromTo(
        this.fill.uBuild,
        { value: isBuild ? 0 : 1 },
        { value: 1, duration: duration * s, ease: "sine.inOut" },
        0,
      )
      .fromTo(
        this.fill.uOpacity,
        { value: 0 },
        { value: 1, duration: CONFIG.build.fade * s, ease: "sine.out" },
        0,
      )
      .fromTo(
        this.intro,
        {
          turn: THREE.MathUtils.degToRad(CONFIG.build.turn),
          scale: CONFIG.build.scale,
        },
        {
          turn: 0,
          scale: 1,
          duration: duration * 1.25 * s,
          ease: "power3.out",
        },
        0,
      );
  }

  /**
   * Events.
   */
  // Locomotive's progress over the hero, when this tower is in it.
  onProgress = (event: Event) => {
    const { target, progress } = (event as CustomEvent).detail;

    if ((target as Element).contains(this.element)) this.scroll = progress;
  };

  /**
   * Loop.
   */
  // pointer: client coordinates, null when there is none.
  update(
    time: number,
    deltaTime: number,
    host: DOMRect,
    isOnScreen: boolean,
    pointer: THREE.Vector2 | null,
  ) {
    const rect = this.element.getBoundingClientRect();

    this.group.visible =
      isOnScreen &&
      this.rig.children.length > 0 &&
      rect.width > 0 &&
      rect.height > 0;

    if (!this.group.visible) return;

    // The canvas camera counts in CSS pixels, origin at the host's centre.
    this.group.position.set(
      rect.left + rect.width / 2 - (host.left + host.width / 2),
      host.top + host.height / 2 - (rect.top + rect.height / 2),
      0,
    );

    // Same framing as the original: the element's height spans `half * 2`.
    const half = Math.max(1.25, this.height * 0.62) / CONFIG.zoom;
    this.group.scale.setScalar(rect.height / 2 / half);

    this.iso.quaternion.copy(ISO);

    this.updateTurn(deltaTime, pointer);
    this.updateFloat(time);
    this.updateFill(deltaTime);
  }

  // The tilt toward the cursor turns the whole tower in screen space; the
  // intro and the scroll turn it about its own vertical axis.
  updateTurn(deltaTime: number, pointer: THREE.Vector2 | null) {
    const { degToRad, damp } = THREE.MathUtils;
    const { yaw, pitch, smoothing } = CONFIG.pointer;
    const still = device.reducedMotion;

    const x =
      pointer && !still ? (pointer.x / responsive.screen.width) * 2 - 1 : 0;
    const y =
      pointer && !still ? (pointer.y / responsive.screen.height) * 2 - 1 : 0;

    this.tilt.x = damp(this.tilt.x, x, smoothing, deltaTime);
    this.tilt.y = damp(this.tilt.y, y, smoothing, deltaTime);
    this.group.rotation.set(
      degToRad(this.tilt.y * pitch),
      degToRad(this.tilt.x * yaw),
      0,
    );

    // Like a keyframe pair: every axis eases from rest to CONFIG.scroll
    // together, so it turns in 3D rather than on a spit.
    const scroll = still ? 0 : this.scroll;
    const to = CONFIG.scroll;
    this.turn.rotation.set(
      degToRad(scroll * to.x),
      this.intro.turn + degToRad(scroll * to.y),
      degToRad(scroll * to.z),
    );
    this.turn.scale.setScalar(this.intro.scale);
  }

  updateFill(deltaTime: number) {
    const { smoothing, lineStyle } = CONFIG.transition;
    const target = this.isFilled ? CONFIG.transition.mix : 0;

    if (this.isSweeping) {
      // `reveal()` drives it.
    } else if (device.reducedMotion) {
      this.eased = this.mix = target;
    } else {
      const { damp } = THREE.MathUtils;
      this.eased = damp(this.eased, target, smoothing, deltaTime);
      this.mix = damp(this.mix, this.eased, smoothing, deltaTime);
    }

    const s = CONFIG.transition.softness;
    this.fill.uFill.value = this.mix;
    // The front runs across the whole tower, from just outside one end to
    // just outside the other.
    const travel = this.mix * (this.height + 2 * s);
    this.fill.uFillY.value =
      CONFIG.transition.direction === "down"
        ? this.height + s - travel
        : -s + travel;

    // Also drawn for the x-ray, unless there is none to show.
    if (this.hidden) {
      this.hidden.visible =
        lineStyle === "transparent" ||
        (CONFIG.fluid.enabled && CONFIG.fluid.xray > 0);
    }
  }

  updateFloat(time: number) {
    // drei <Float>-style idle motion.
    if (device.reducedMotion) {
      this.rig.position.y = 0;
      this.rig.rotation.set(0, 0, 0);
      return;
    }

    const t = time * CONFIG.float.speed;
    const { amp, tilt } = CONFIG.float;

    this.rig.position.y = Math.sin(t * 1.3) * amp;
    this.rig.rotation.set(
      Math.sin(t * 0.9) * tilt,
      Math.sin(t * 0.5) * tilt * 2,
      Math.cos(t * 0.7) * tilt,
    );
  }
}
