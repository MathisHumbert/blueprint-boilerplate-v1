import * as THREE from "three";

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

  constructor({ host }: { host: HTMLElement }) {
    this.host = host;

    this.createRenderer();
    this.createCamera();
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
    ].map((element) => new Tower({ element, scene: this.scene }));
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
  }

  /**
   * Loop.
   */
  update(time: number) {
    const host = this.host.getBoundingClientRect();
    const isOnScreen = host.bottom > 0 && host.top < responsive.screen.height;

    this.towers.forEach((tower) => tower.update(time, host, isOnScreen));

    // Off screen, the canvas is cleared once, then nothing is drawn until a
    // tower comes back.
    const isEmpty = !this.towers.some(({ group }) => group.visible);

    if (isEmpty && this.isCleared) return;

    this.renderer.render(this.scene, this.camera);
    this.isCleared = isEmpty;
  }
}
