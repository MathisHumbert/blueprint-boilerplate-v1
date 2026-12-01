import * as THREE from "three";

import Canvas from "./Canvas";

import { device } from "../classes/Device";
import { events, type FrameData } from "../utils/events";

/**
 * Finds every `[data-canvas]` host on the page, gives each its own Canvas,
 * and drives them all from the app's ticker and resize.
 */
export default class CanvasManager {
  canvases: Canvas[];
  isShown = false;
  // Last mouse position, in client coordinates; null before the first move,
  // after it leaves the window, and on touch screens.
  pointer: THREE.Vector2 | null = null;

  constructor() {
    this.canvases = [
      ...document.querySelectorAll<HTMLElement>("[data-canvas]"),
    ].map((host) => new Canvas({ host }));

    this.addEventListeners();

    // Loaded after the page was revealed, or before: the towers build either way.
    if (document.documentElement.classList.contains("is-ready")) this.reveal();
    else events.on("page:revealed", this.reveal);

    if (import.meta.env.DEV) {
      import("./gui").then(({ default: createGui }) => createGui(this));
    }
  }

  /**
   * Animations.
   */
  // Nothing is drawn before the page is revealed.
  show() {
    this.isShown = true;
  }

  // The towers' intro, once the preloader has handed over.
  reveal = () => {
    this.canvases.forEach(({ towers }) =>
      towers.forEach((tower) => tower.reveal()),
    );
  };

  /**
   * Events.
   */
  onResize = () => {
    this.canvases.forEach((canvas) => canvas.resize());
  };

  onMouseMove = (event: MouseEvent | TouchEvent) => {
    if (device.isTouch || !("clientX" in event)) return;

    this.pointer ??= new THREE.Vector2();
    this.pointer.set(event.clientX, event.clientY);
  };

  onMouseLeave = () => {
    this.pointer = null;
  };

  /**
   * Listeners.
   */
  addEventListeners() {
    events.on("resize", this.onResize);
    events.on("touchmove", this.onMouseMove);
    document.documentElement.addEventListener("mouseleave", this.onMouseLeave);
    events.on("end-update", this.update);
  }

  /**
   * Loop.
   */
  update = ({ time, deltaTime }: FrameData) => {
    if (!this.isShown) return;

    this.canvases.forEach((canvas) =>
      canvas.update(time, deltaTime, this.pointer),
    );
  };
}
