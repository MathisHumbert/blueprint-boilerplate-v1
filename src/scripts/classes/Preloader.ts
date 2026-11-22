import imagesLoaded from "imagesloaded";
import FontFaceObserver from "fontfaceobserver";

import { device } from "./Device";
import { events } from "../utils/events";

export interface PreloaderOptions {
  images?: boolean;
  fonts?: boolean | string[];
  videos?: boolean;
  tower?: boolean;
  webComponents?: boolean;
  timeout?: number;
}

const DEFAULT_FONTS = ["Suisse Intl"];

const PRELOAD_DEFAULTS: Required<PreloaderOptions> = {
  images: true,
  fonts: true,
  videos: false,
  tower: true,
  webComponents: true,
  timeout: 5000,
};

export default class Preloader {
  private options: PreloaderOptions;

  constructor(options: PreloaderOptions = {}) {
    this.options = options;
  }

  preloadPage(options: PreloaderOptions = {}) {
    return this.run({ ...PRELOAD_DEFAULTS, ...this.options, ...options }).then(
      () => {
        events.emit("page:loaded");
      },
    );
  }

  private run(options: Required<PreloaderOptions>) {
    const tasks: Promise<unknown>[] = [];

    if (options.images) {
      tasks.push(this.loadImages());
    }

    if (options.fonts) {
      tasks.push(this.loadFonts(options));
    }

    if (options.videos) {
      tasks.push(this.loadVideos(options));
    }

    if (options.tower) {
      tasks.push(this.loadTower(options));
    }

    if (options.webComponents) {
      tasks.push(this.loadWebComponents(options));
    }

    return Promise.all(tasks);
  }

  // Not the lazy ones: they only load once in view, and one sitting out of
  // view (clipped, or further down) would hold the page back for good.
  private loadImages() {
    const $images = Array.from(document.images).filter(
      ($image) => $image.loading !== "lazy",
    );

    return new Promise<void>((resolve) => {
      imagesLoaded($images, () => resolve());
    });
  }

  private loadFonts({ fonts, timeout }: Required<PreloaderOptions>) {
    const families = Array.isArray(fonts) ? fonts : DEFAULT_FONTS;

    return Promise.all(
      families.map((family) =>
        new FontFaceObserver(family).load(null, timeout).catch(() => {
          console.warn(`Font "${family}" failed to load within ${timeout}ms`);
        }),
      ),
    );
  }

  private loadVideos({ timeout }: Required<PreloaderOptions>) {
    const videos = Array.from(
      document.querySelectorAll<HTMLVideoElement>("video[data-src]"),
    ).filter((video) => video.getBoundingClientRect().top < window.innerHeight);

    if (videos.length === 0) {
      return Promise.resolve();
    }

    return Promise.race([
      Promise.all(videos.map((video) => this.loadVideo(video))),
      new Promise((resolve) => setTimeout(resolve, timeout)),
    ]);
  }

  private loadVideo(video: HTMLVideoElement) {
    return new Promise<void>((resolve) => {
      if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        resolve();
        return;
      }

      const done = () => {
        video.removeEventListener("canplay", done);
        video.removeEventListener("error", done);
        resolve();
      };

      video.addEventListener("canplay", done, { once: true });
      video.addEventListener("error", done, { once: true });

      if (!video.src && video.dataset.src) {
        video.src = video.dataset.src;
        video.load();
      }
    });
  }

  // Same gate as the canvas in index.ts: no tower or no WebGL means no three
  // in the bundle. The import is the chunk the canvas loads anyway, and
  // loadModel() is cached, so the model is fetched once.
  private loadTower({ timeout }: Required<PreloaderOptions>) {
    if (!device.hasWebgl || !document.querySelector("[data-tower]")) {
      return Promise.resolve();
    }

    return Promise.race([
      import("../canvas/Tower")
        .then(({ loadModel }) => loadModel())
        .catch(() => {
          console.warn("Tower model failed to load");
        }),
      new Promise((resolve) => setTimeout(resolve, timeout)),
    ]);
  }

  private loadWebComponents({ timeout }: Required<PreloaderOptions>) {
    const tags = new Set(
      Array.from(document.querySelectorAll(":not(:defined)"), (el) =>
        el.tagName.toLowerCase(),
      ),
    );

    if (tags.size === 0) {
      return Promise.resolve();
    }

    return Promise.race([
      Promise.all(Array.from(tags, (tag) => customElements.whenDefined(tag))),
      new Promise((resolve) => setTimeout(resolve, timeout)),
    ]);
  }
}
