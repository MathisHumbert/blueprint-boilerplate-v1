import Canvas from "./Canvas";

import { events, type FrameData } from "../utils/events";

/**
 * Finds every `[data-canvas]` host on the page, gives each its own Canvas,
 * and drives them all from the app's ticker and resize.
 */
export default class CanvasManager {
  canvases: Canvas[];
  isShown = false;

  constructor() {
    this.canvases = [
      ...document.querySelectorAll<HTMLElement>("[data-canvas]"),
    ].map((host) => new Canvas({ host }));

    this.addEventListeners();

    if (import.meta.env.DEV) {
      // import("./gui").then(({ default: createGui }) => createGui());
    }
  }

  /**
   * Animations.
   */
  // Nothing is drawn before the page is revealed.
  show() {
    this.isShown = true;
  }

  /**
   * Events.
   */
  onResize = () => {
    this.canvases.forEach((canvas) => canvas.resize());
  };

  /**
   * Listeners.
   */
  addEventListeners() {
    events.on("resize", this.onResize);
    events.on("end-update", this.update);
  }

  /**
   * Loop.
   */
  update = ({ time }: FrameData) => {
    if (!this.isShown) return;

    this.canvases.forEach((canvas) => canvas.update(time));
  };
}
