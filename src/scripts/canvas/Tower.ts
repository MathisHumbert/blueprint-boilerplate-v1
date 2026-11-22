import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { device } from "../classes/Device";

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
  line: token("--color-blue"),
  // toon shading: key light direction (deg) and the 3 tone bands
  azimuth: -32.5,
  elevation: -0.5,
  threshold: 0.52,
  midThreshold: 0.77,
  midAmount: 0.04,
  softness: 0.01,
  edgeAngle: 30, // creases sharper than this get an outline
  float: { amp: 0.016, speed: 1, tilt: 0.012 },
  zoom: 1, // > 1 = bigger tower in the frame
  // where the iso camera stands (deg): azimuth around the tower, elevation above it
  view: { azimuth: 314, elevation: 28 },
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

const surface = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  polygonOffset: true, // outlines sit on top
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
  uniforms: {
    uLight: { value: new THREE.Color() },
    uShadow: { value: new THREE.Color() },
    uDir: { value: new THREE.Vector3() },
    uT: { value: 0 },
    uMid: { value: 0 },
    uMidAmt: { value: 0 },
    uSoft: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vN;
    void main() {
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uLight, uShadow, uDir; uniform float uT, uMid, uMidAmt, uSoft;
    varying vec3 vN;
    void main() {
      vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
      float l = dot(N, normalize(uDir)) * 0.5 + 0.5;
      float t = smoothstep(uT - uSoft, uT + uSoft, l), h = smoothstep(uMid - uSoft, uMid + uSoft, l);
      vec3 mid = mix(uLight, uShadow, uMidAmt);
      gl_FragColor = vec4(mix(uShadow, mix(mid, uLight, h), t), 1.0);
    }`,
});

const lineMat = new THREE.LineBasicMaterial();

/**
 * Pushes CONFIG into the view and the materials. Runs once here, and again
 * whenever the dev GUI changes a value.
 */
export function applyConfig() {
  const eye = new THREE.Camera();
  eye.position.copy(direction(CONFIG.view.azimuth, CONFIG.view.elevation));
  eye.lookAt(0, 0, 0);
  ISO.copy(eye.quaternion).invert();

  const u = surface.uniforms;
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

  lineMat.color.set(CONFIG.line);
}

applyConfig();

type Model = {
  geometry: THREE.BufferGeometry;
  lines: THREE.BufferGeometry;
  height: number;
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
    const geos = [Bottom.geometry];
    const seams = [base];

    for (let i = 0; i < n - 2; i++) {
      geos.push(Module.geometry.clone().translate(0, base + i * pitch - lo, 0));
      seams.push(base + (i + 1) * pitch);
    }
    geos.push(
      Top.geometry
        .clone()
        .translate(0, base + (n - 2) * pitch - Top.userData.cutLo, 0),
    );

    const geometry = mergeGeometries(geos, false);
    geometry.computeBoundingBox();

    // Outlines, minus the open edges where the stacked pieces meet.
    const eg = new THREE.EdgesGeometry(geometry, CONFIG.edgeAngle);
    const src = eg.attributes.position.array as Float32Array;
    const keep: number[] = [];
    const onSeam = (y: number) => seams.some((s) => Math.abs(y - s) < 2e-3);

    for (let i = 0; i < src.length; i += 6) {
      if (!(onSeam(src[i + 1]) && onSeam(src[i + 4]))) {
        keep.push(...src.subarray(i, i + 6));
      }
    }
    eg.dispose();

    const lines = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(keep, 3),
    );

    return { geometry, lines, height: geometry.boundingBox!.max.y };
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
  offset = new THREE.Group(); // recentres on the tower's middle
  rig = new THREE.Group(); // what floats

  height = 1.9;

  constructor({
    element,
    scene,
  }: {
    element: HTMLElement;
    scene: THREE.Scene;
  }) {
    this.element = element;

    this.group.add(this.iso);
    this.iso.add(this.offset);
    this.offset.add(this.rig);

    this.group.visible = false;
    scene.add(this.group);

    loadModel()
      .then(({ geometry, lines, height }) => {
        this.height = height;
        this.offset.position.y = -height / 2;
        this.rig.add(
          new THREE.Mesh(geometry, surface),
          new THREE.LineSegments(lines, lineMat),
        );
      })
      .catch((error) => console.error("[Tower]", error));
  }

  /**
   * Loop.
   */
  update(time: number, host: DOMRect, isOnScreen: boolean) {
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
