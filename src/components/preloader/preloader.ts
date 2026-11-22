import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";

import { device } from "../../scripts/classes/Device";
import { events } from "../../scripts/utils/events";
import { mattEasing } from "../../scripts/utils/easing";

gsap.registerPlugin(DrawSVGPlugin);

const BARS = { duration: 0.9, stagger: 0.1, ease: mattEasing };
const RINGS = { duration: 0.9, stagger: 0.1, ease: "power3.out" };
const MOVE = { duration: 1.2, ease: mattEasing };
const FADE = { duration: 0.6, ease: "sine.out" };

/**
 * Builds the logo — bars, then rings — while the page loads, then moves it
 * onto the first visible `[data-logo-target]` and removes itself. The
 * target is the same logo at the same place on the same blue, so the swap is
 * invisible.
 */
export class Preloader extends HTMLElement {
  private $logo: SVGSVGElement | null;

  private intro: gsap.core.Timeline | null = null;
  private loaded: Promise<void>;
  private resolveLoaded!: () => void;

  constructor() {
    super();

    this.$logo = this.querySelector('[data-preloader="logo"]');

    this.loaded = new Promise((resolve) => (this.resolveLoaded = resolve));
  }

  /**
   * Lifecycle
   */
  connectedCallback() {
    events.on("page:loaded", this.resolveLoaded);

    this.build();
  }

  disconnectedCallback() {
    events.off("page:loaded", this.resolveLoaded);

    this.intro?.kill();
    gsap.killTweensOf([this.$logo, this]);
  }

  /**
   * Methods
   */
  private get speed() {
    return device.reducedMotion ? 0 : 1;
  }

  // Bars draw as strokes from the bottom, then each ring grows both ways out
  // of its bar (50% of an ellipse is 9 o'clock) and closes on the far side.
  private build() {
    const bars = this.querySelectorAll('[data-preloader="bar"]');
    const rings = this.querySelectorAll('[data-preloader="ring"]');
    const s = this.speed;

    this.intro = gsap
      .timeline({ defaults: { delay: 0.2 } })
      .fromTo(
        bars,
        { drawSVG: "0%", visibility: "visible" },
        {
          drawSVG: "100%",
          duration: BARS.duration * s,
          stagger: BARS.stagger * s,
          ease: BARS.ease,
        },
      )
      .fromTo(
        rings,
        { drawSVG: "50% 50%", visibility: "visible" },
        {
          drawSVG: "0% 100%",
          duration: RINGS.duration * s,
          stagger: RINGS.stagger * s,
          ease: RINGS.ease,
        },
        `-=${0.4 * s}`,
      );
  }

  // Hero logo at the top of the page, nav logo further down: whichever is
  // showing. `checkVisibility` sees the `invisible` class on an ancestor too.
  private findTarget() {
    return Array.from(
      document.querySelectorAll<SVGElement>("[data-logo-target]"),
    ).find((el) => el.checkVisibility?.({ visibilityProperty: true }) ?? true);
  }

  private land(timeline: gsap.core.Timeline) {
    const target = this.findTarget();

    if (!this.$logo || !target) return false;

    // Both boxes share the logo's aspect ratio, so one scale maps one onto
    // the other.
    const from = this.$logo.getBoundingClientRect();
    const to = target.getBoundingClientRect();

    // Inverted: the logo is laid out at the target's box straight away and
    // starts scaled down to where it was. Scaling the small one up would
    // leave it a blown-up bitmap at the end — soft next to the crisp target,
    // a visible flash when the preloader goes. This way it ends with no
    // transform at all, rendered exactly like the target.
    gsap.set(this.$logo, {
      position: "fixed",
      left: to.left,
      top: to.top,
      width: to.width,
      height: to.height,
      x: from.left - to.left,
      y: from.top - to.top,
      scale: from.width / to.width,
      transformOrigin: "0 0",
      // GSAP rounds px boxes by default: off by a fraction, the edges would
      // shift on the swap.
      autoRound: false,
    });

    timeline.to(this.$logo, {
      x: 0,
      y: 0,
      scale: 1,
      color: getComputedStyle(target).color,
      duration: MOVE.duration * this.speed,
      ease: MOVE.ease,
      clearProps: "transform",
    });

    return true;
  }

  public async play() {
    await Promise.all([this.intro, this.loaded]);

    return new Promise<void>((resolve) => {
      const timeline = gsap.timeline({
        onComplete: () => {
          // First, while it still covers the page: the app sets is-ready,
          // and with it `.site` keeps its full opacity once this is gone.
          resolve();

          requestAnimationFrame(() => this.remove());
        },
      });

      // Landed: the hero underneath is the same blue with the same logo in
      // the same place, so the preloader is simply removed — no fade. The
      // rest of the hero fades in on `is-ready` (`reveal-fade`).
      // No target to land on: nothing to hand over to, so it fades out.
      if (!this.land(timeline)) {
        timeline.to(this, {
          opacity: 0,
          duration: FADE.duration * this.speed,
          ease: FADE.ease,
        });
      }
    });
  }
}

if (!customElements.get("c-preloader")) {
  customElements.define("c-preloader", Preloader);
}
