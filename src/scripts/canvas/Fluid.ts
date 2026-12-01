import * as THREE from "three";

import { CONFIG } from "./Tower";

// The trail is soft, a quarter of the canvas resolution is plenty.
const SCALE = 0.25;

/**
 * The cursor's ink, in screen space over one canvas. The trail holds ink in
 * r and the stroke's velocity in g/b (uv per 60 fps frame). Each frame:
 * - the last trail is carried along its own velocity, which slows down
 *   (a cheap advection: streaks follow the gesture and curl as they stop),
 *   plus a little drift on a noise field, and fades;
 * - a disc is stamped along the pointer's path, as wide and as inky as the
 *   pointer is fast: a still cursor adds nothing, so the stain closes.
 * Towers read it to show their lines where it is wet.
 */
export default class Fluid {
  renderer: THREE.WebGLRenderer;
  targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  material: THREE.ShaderMaterial;

  // Read by the tower materials: the latest trail, and the canvas drawing
  // buffer size to map gl_FragCoord onto it.
  uniforms = {
    uTrail: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uNoise: { value: 0 },
    uNoiseScale: { value: 1 },
    // CSS size of the canvas: LineMaterial's own name, so it replaces that
    // material's uniform and line widths count in CSS px.
    resolution: { value: new THREE.Vector2(1, 1) },
  };

  from: THREE.Vector2 | null = null; // last stamped point, in uv
  // Damped: pointer events and frames do not line up, so the raw per-frame
  // move is 0 one frame and double the next.
  strength = 0; // 0 = still, 1 = at CONFIG.fluid.speed or faster
  velocity = new THREE.Vector2(); // uv per 60 fps frame
  private move = new THREE.Vector2();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;

    const target = () =>
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
      });
    this.targets = [target(), target()];

    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPrev: { value: null },
        uFrom: { value: new THREE.Vector2() },
        uTo: { value: new THREE.Vector2() },
        uVelocity: { value: new THREE.Vector2() },
        uActive: { value: 0 },
        uStrength: { value: 0 },
        uRadius: { value: 0 },
        uDecay: { value: 1 },
        uVelocityDecay: { value: 1 },
        uAdvect: { value: 0 },
        uWobble: { value: 0 },
        uAspect: { value: 1 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPrev;
        uniform vec2 uFrom, uTo, uVelocity;
        uniform float uActive, uStrength, uRadius, uDecay, uVelocityDecay;
        uniform float uAdvect, uWobble, uAspect, uTime;
        varying vec2 vUv;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }

        void main() {
          vec2 a = vec2(uAspect, 1.0);

          // Semi-Lagrangian: what lands here came from upstream, along the
          // velocity stored here. Plus a slowly turning noise drift, so the
          // trail still spreads once the stroke has stopped.
          vec2 velocity = texture2D(uPrev, vUv).gb;
          float n = noise(vUv * a * 5.0 + uTime * 0.25) * 6.2831;
          vec2 drift = vec2(cos(n), sin(n)) * uWobble / a;
          vec4 prev = texture2D(uPrev, vUv - velocity * uAdvect - drift);
          float ink = prev.r * uDecay;
          vec2 flow = prev.gb * uVelocityDecay;

          // A disc swept along the pointer's path this frame, so fast moves
          // leave a continuous stroke rather than dots. It inks, and hands
          // the pointer's velocity to the trail.
          vec2 p = vUv * a, f = uFrom * a, ft = uTo * a - f;
          float h = clamp(dot(p - f, ft) / max(dot(ft, ft), 1e-8), 0.0, 1.0);
          float d = length(p - f - ft * h);
          float disc = (1.0 - smoothstep(0.0, uRadius, d)) * uActive * uStrength;

          ink = max(ink, disc);
          flow = mix(flow, uVelocity, disc);

          gl_FragColor = vec4(ink, flow, 1.0);
        }`,
    });

    // Drawn in clip space straight from the vertex shader: never culled.
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.uniforms.uTrail.value = this.targets[0].texture;
  }

  /**
   * Events.
   */
  resize(width: number, height: number) {
    this.renderer.getDrawingBufferSize(this.uniforms.uResolution.value);
    this.uniforms.resolution.value.set(width, height);

    const w = Math.max(1, Math.round(width * SCALE));
    const h = Math.max(1, Math.round(height * SCALE));

    this.targets.forEach((target) => {
      target.setSize(w, h);
      this.renderer.setRenderTarget(target);
      this.renderer.clear();
    });
    this.renderer.setRenderTarget(null);

    this.material.uniforms.uAspect.value = width / Math.max(1, height);
  }

  /**
   * Loop. `pointer` is in uv over the canvas (y up), null when there is none.
   */
  update(
    time: number,
    deltaTime: number,
    height: number,
    pointer: THREE.Vector2 | null,
  ) {
    const {
      enabled,
      radius,
      minRadius,
      speed,
      decay,
      advect,
      velocityDecay,
      wobble,
      noise,
      noiseScale,
    } = CONFIG.fluid;
    // No time, no step: the velocity divides by it, and one NaN in the
    // trail would spread through the whole simulation for good.
    if (!(deltaTime > 0)) return;

    const u = this.material.uniforms;
    const isActive = enabled && pointer !== null;
    const frames = deltaTime * 60; // in 60 fps frames
    const { damp } = THREE.MathUtils;

    // A new stroke starts where the pointer is, not where it left.
    if (!isActive) this.from = null;
    else this.from ??= pointer.clone();

    this.move.set(0, 0);
    u.uActive.value = isActive ? 1 : 0;
    if (isActive) {
      this.move.subVectors(pointer, this.from!);
      u.uFrom.value.copy(this.from!);
      u.uTo.value.copy(pointer);
      this.from!.copy(pointer);
    }

    // CSS px per s, the canvas being height × aspect wide.
    const width = height * this.material.uniforms.uAspect.value;
    const pxPerSecond =
      Math.hypot(this.move.x * width, this.move.y * height) /
      Math.max(deltaTime, 1e-4);
    const strength = Math.min(1, pxPerSecond / Math.max(1, speed));

    this.strength = damp(this.strength, strength, 10, deltaTime);
    this.velocity.x = damp(
      this.velocity.x,
      this.move.x / frames,
      10,
      deltaTime,
    );
    this.velocity.y = damp(
      this.velocity.y,
      this.move.y / frames,
      10,
      deltaTime,
    );

    u.uStrength.value = this.strength;
    u.uVelocity.value.copy(this.velocity);
    // Faster = wider, from minRadius × radius at a crawl.
    const r = radius * THREE.MathUtils.lerp(minRadius, 1, this.strength);
    u.uRadius.value = r / Math.max(1, height);
    // Per 60 fps frame, so the trail behaves the same at any frame rate.
    u.uDecay.value = Math.pow(decay, frames);
    u.uVelocityDecay.value = Math.pow(velocityDecay, frames);
    u.uAdvect.value = advect * frames;
    u.uWobble.value = wobble * 0.001 * frames;
    u.uTime.value = time;
    this.uniforms.uTime.value = time;
    this.uniforms.uNoise.value = noise;
    this.uniforms.uNoiseScale.value = noiseScale;

    const [read, write] = this.targets;
    u.uPrev.value = read.texture;

    this.renderer.setRenderTarget(write);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);

    this.targets = [write, read];
    this.uniforms.uTrail.value = write.texture;
  }
}
