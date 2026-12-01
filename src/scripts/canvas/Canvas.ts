import * as THREE from "three";

import Fluid from "./Fluid";
import Tower from "./Tower";

import { responsive } from "../classes/Responsive";

// Far enough that a tower turned in depth never clips, at any size.
const DEPTH = 10000;

/**
 * One WebGL canvas, living inside its host element (`[data-canvas]`), so it
 * stacks, scrolls and clips with the DOM around it like any other child.
 */
export default class Canvas {
  host: HTMLElement;
  renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera!: THREE.OrthographicCamera;

  towers: Tower[] = [];
  isCleared = false;
  fluid!: Fluid;
  uv = new THREE.Vector2();

  constructor({ host }: { host: HTMLElement }) {
    this.host = host;

    this.createRenderer();
    this.createCamera();
    this.fluid = new Fluid(this.renderer);
    this.createTowers();

    this.resize();
  }

  /**
   * Three.
   */
  createRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.className = "pointer-events-none absolute inset-0 block size-full";
    this.host.appendChild(canvas);
  }

  // Orthographic, in CSS pixels, origin at the host's centre: a mesh is
  // placed straight from getBoundingClientRect().
  createCamera() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -DEPTH, DEPTH);
  }

  createTowers() {
    this.towers = [
      ...this.host.querySelectorAll<HTMLElement>("[data-tower]"),
    ].map(
      (element) =>
        new Tower({ element, scene: this.scene, fluid: this.fluid.uniforms }),
    );
  }

  /**
   * Events.
   */
  getDpr() {
    return Math.min(window.devicePixelRatio, 2);
  }

  resize() {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;

    this.renderer.setPixelRatio(this.getDpr());
    // false: CSS sizes the element, three only sizes the drawing buffer.
    this.renderer.setSize(width, height, false);

    Object.assign(this.camera, {
      left: -width / 2,
      right: width / 2,
      top: height / 2,
      bottom: -height / 2,
    });
    this.camera.updateProjectionMatrix();

    this.fluid.resize(width, height);
  }

  /**
   * Loop.
   */
  // pointer: client coordinates, null when there is none to hover with.
  update(time: number, deltaTime: number, pointer: THREE.Vector2 | null) {
    const host = this.host.getBoundingClientRect();
    const isOnScreen = host.bottom > 0 && host.top < responsive.screen.height;

    this.towers.forEach((tower) =>
      tower.update(time, deltaTime, host, isOnScreen, pointer),
    );

    // Off screen, the canvas is cleared once, then nothing is drawn until a
    // tower comes back.
    const isEmpty = !this.towers.some(({ group }) => group.visible);

    if (isEmpty && this.isCleared) return;

    // Read every frame, not on mousemove: the page scrolls under a still
    // cursor, and the ink keeps fading.
    const isInside =
      pointer &&
      pointer.x >= host.left &&
      pointer.x <= host.right &&
      pointer.y >= host.top &&
      pointer.y <= host.bottom;

    if (isInside) {
      this.uv.set(
        (pointer.x - host.left) / host.width,
        1 - (pointer.y - host.top) / host.height,
      );
    }

    this.fluid.update(time, deltaTime, host.height, isInside ? this.uv : null);

    this.renderer.render(this.scene, this.camera);
    this.isCleared = isEmpty;
  }
}
