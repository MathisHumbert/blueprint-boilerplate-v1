import "./classes/WindowEvents";
import "./classes/Gsap";

import Preloader from "./classes/Preloader";
import AnimationManager from "./classes/AnimationManager";
import Scroll from "./classes/Scroll";

import { device } from "./classes/Device";

import { events } from "./utils/events";
import { nextFrame } from "./utils/math";

import type CanvasManager from "./canvas";
import type { Preloader as PreloaderElement } from "../components/preloader/preloader";

if (window.history.scrollRestoration) {
  window.history.scrollRestoration =
    import.meta.env.MODE === "development" ? "auto" : "manual";
}

class App {
  private preloader: Preloader;
  private animationManager: AnimationManager;
  private canvas: CanvasManager | null = null;
  private isRevealed = false;

  constructor() {
    Scroll.init();

    // No canvas host on the page: no three in the bundle, no WebGL context.
    if (device.hasWebgl && document.querySelector("[data-canvas]")) {
      import("./canvas").then(({ default: CanvasManager }) => {
        this.canvas = new CanvasManager();
        if (this.isRevealed) this.canvas.show();
      });
    }

    this.preloader = new Preloader();
    this.animationManager = new AnimationManager();

    this.preloader.preloadPage();

    events.on("page:loaded", this.onPreloaded);
  }

  onPreloaded = async () => {
    this.animationManager.create();
    this.isRevealed = true;
    this.canvas?.show();

    await nextFrame();

    // optional participant: no element means no wait, and nothing else in the
    // app knows whether a preloader ran
    await document.querySelector<PreloaderElement>("c-preloader")?.play();

    document.documentElement.classList.add("is-ready");
    events.emit("page:revealed");

    Scroll.start();
  };
}

new App();
