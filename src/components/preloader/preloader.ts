import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";

import { device } from "../../scripts/classes/Device";
import { expoOut, mattEasing } from "../../scripts/utils/easing";

gsap.registerPlugin(DrawSVGPlugin);

// The counter creeps toward CREEP.value — fast, then slower and slower — and
// only finishes once the page has loaded and MIN_DURATION has passed, so a
// fast load still shows the build.
const CREEP = { value: 90, duration: 8 };
const MIN_DURATION = 2.4;
// s, the most the creep moves in one frame. The app turns GSAP's lag
// smoothing off (classes/Gsap.ts), and the page's load blocks the main thread
// in bursts (scripts, Three, the model, the shaders): on the clock, the
// rings would jump the whole stall at once. Capped, they pause instead.
const MAX_STEP = 1 / 30;
const FINISH = { duration: 0.8, ease: expoOut };
const COUNTER_OUT = { duration: 1, ease: expoOut };
const BARS = { duration: 0.9, stagger: 0.1, ease: mattEasing };
const MOVE = { duration: 1.2, ease: mattEasing };
const FADE = { duration: 0.6, ease: "sine.out" };

/**
 * The intro, in three beats:
 * 1. Loading: a counter runs to 100 while the logo's two rings draw, both
 *    ways out of their bar's side, as far as the counter has got.
 * 2. The logo: the counter slides out, the bars draw from the bottom.
 * 3. The hand-over: the preloader's blue and grid give way to the hero's —
 *    the same, at the same place — so the hero reveals around the logo while
 *    it moves, inside the page, onto the first visible `[data-logo-target]`.
 *    Then both remove themselves.
 */
export class Preloader extends HTMLElement {
  private $logo: SVGSVGElement | null;
  private $grid: HTMLElement | null;
  private $counter: HTMLElement | null;
  private $rings: NodeListOf<SVGEllipseElement>;
  private $bars: NodeListOf<SVGLineElement>;

  private progress = { value: 0 };
  private startedAt = 0;
  private creep: gsap.core.Tween | null = null;
  private outro: gsap.core.Timeline | null = null;

  constructor() {
    super();

    this.$logo = this.querySelector('[data-preloader="logo"]');
    this.$grid = this.querySelector('[data-preloader="grid"]');
    this.$counter = this.querySelector('[data-preloader="counter"]');
    this.$rings = this.querySelectorAll('[data-preloader="ring"]');
    this.$bars = this.querySelectorAll('[data-preloader="bar"]');
  }

  /**
   * Lifecycle
   */
  connectedCallback() {
    this.startedAt = performance.now();

    gsap.set(this.$rings, { visibility: "visible" });
    this.render();

    if (device.reducedMotion) return;

    this.creep = gsap.to(this.progress, {
      value: CREEP.value,
      duration: CREEP.duration,
      ease: expoOut,
      paused: true,
      onUpdate: this.render,
    });

    gsap.ticker.add(this.tick);
  }

  disconnectedCallback() {
    this.stopCreep();
    this.outro?.kill();
  }

  /**
   * Methods
   */
  private get speed() {
    return device.reducedMotion ? 0 : 1;
  }

  // Ticker callback: deltaTime in ms.
  private tick = (_time: number, deltaTime: number) => {
    if (!this.creep) return;

    const step = Math.min(deltaTime / 1000, MAX_STEP);
    this.creep.time(this.creep.time() + step);
  };

  private stopCreep() {
    gsap.ticker.remove(this.tick);
    this.creep?.kill();
    this.creep = null;
  }

  private render = () => {
    const value = this.progress.value;

    if (this.$counter) {
      this.$counter.textContent = String(Math.round(value)).padStart(3, "0");
    }

    // 50% of an ellipse is 9 o'clock, against its bar: the ring grows both
    // ways from there and closes on the far side at 100.
    gsap.set(this.$rings, { drawSVG: `${50 - value / 2}% ${50 + value / 2}%` });
  };

  // Hero logo at the top of the page, nav logo further down: whichever is
  // showing. `checkVisibility` sees the `invisible` class on an ancestor too.
  private findTarget() {
    return Array.from(
      document.querySelectorAll<SVGElement>("[data-logo-target]"),
    ).find((el) => el.checkVisibility?.({ visibilityProperty: true }) ?? true);
  }

  // From here the page shows through: the hero underneath has the same blue
  // and the same grid, so only what it adds — its reveal — is seen.
  private handOver(resolve: () => void) {
    resolve();

    gsap.set(this, { backgroundColor: "transparent", pointerEvents: "none" });
    gsap.set(this.$grid, { visibility: "hidden" });
  }

  private land(timeline: gsap.core.Timeline, resolve: () => void) {
    const logo = this.$logo;
    const target = this.findTarget();

    if (!logo || !target) return false;

    timeline
      .add(() => {
        // The page shows through now: the target must not show under the
        // logo flying onto it.
        target.style.visibility = "hidden";
        this.moveNextTo(logo, target);
        this.handOver(resolve);
      })
      .to(logo, {
        x: 0,
        y: 0,
        scale: 1,
        color: getComputedStyle(target).color,
        duration: MOVE.duration * this.speed,
        ease: MOVE.ease,
        onComplete: () => {
          target.style.visibility = "";
          logo.remove();
        },
      });

    return true;
  }

  // Into the page, just before the target: it flies in the target's layer,
  // so whatever covers the target (the hero's tower) covers it too, instead
  // of the preloader's layer holding it above everything.
  //
  // Inverted: laid out at the target's box and scaled down to where it was.
  // Scaling the small one up would leave it a blown-up bitmap at the end —
  // soft next to the crisp target, a visible flash on the swap. This way it
  // ends with no transform at all, rendered exactly like the target. Both
  // boxes share the logo's aspect ratio, so one scale maps one onto the other.
  private moveNextTo(logo: SVGSVGElement, target: SVGElement) {
    const from = logo.getBoundingClientRect();
    const to = target.getBoundingClientRect();

    target.before(logo);

    // GSAP rounds px boxes by default: off by a fraction, the edges would
    // shift on the swap.
    gsap.set(logo, {
      position: "absolute",
      left: 0,
      top: 0,
      x: 0,
      y: 0,
      scale: 1,
      width: to.width,
      height: to.height,
      transformOrigin: "0 0",
      autoRound: false,
    });

    // Wherever its containing block is: measured at its origin.
    const origin = logo.getBoundingClientRect();

    gsap.set(logo, {
      left: to.left - origin.left,
      top: to.top - origin.top,
      x: from.left - to.left,
      y: from.top - to.top,
      scale: from.width / to.width,
    });
  }

  // Called once the page has loaded. Resolves when the hand-over starts, not
  // when it ends: the hero reveals while the logo lands.
  public play() {
    const elapsed = (performance.now() - this.startedAt) / 1000;
    const s = this.speed;

    return new Promise<void>((resolve) => {
      this.outro = gsap.timeline({
        delay: Math.max(MIN_DURATION - elapsed, 0) * s,
        onComplete: () => this.remove(),
      });

      this.outro
        .add(() => this.stopCreep())
        .to(this.progress, {
          value: 100,
          duration: FINISH.duration * s,
          ease: FINISH.ease,
          onUpdate: this.render,
        })
        .addLabel("logo")
        .to(
          this.$counter,
          {
            yPercent: 125,
            duration: COUNTER_OUT.duration * s,
            ease: COUNTER_OUT.ease,
          },
          "logo",
        )
        .fromTo(
          this.$bars,
          { drawSVG: "0%", visibility: "visible" },
          {
            drawSVG: "100%",
            duration: BARS.duration * s,
            stagger: BARS.stagger * s,
            ease: BARS.ease,
          },
          "logo",
        );

      // No target to land on: nothing to hand over to, so it fades out.
      if (!this.land(this.outro, resolve)) {
        this.outro
          .add(() => resolve())
          .to(this, {
            opacity: 0,
            duration: FADE.duration * s,
            ease: FADE.ease,
          });
      }
    });
  }
}

if (!customElements.get("c-preloader")) {
  customElements.define("c-preloader", Preloader);
}
