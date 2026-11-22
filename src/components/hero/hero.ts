import { events } from "../../scripts/utils/events";
import { responsive } from "../../scripts/classes/Responsive";
import { clamp } from "../../scripts/utils/math";

// The logo's scale at the top of the page, at most: smaller when the
// viewport is too short for it.
const MAX_SCALE = 16.2;

// rem between the logo and the title, and between the title and the row at
// the bottom of the hero. The first one is also in the title's `top`.
const GAP = 2;

/**
 * Locomotive owns the scroll progress: `data-scroll-css-progress` writes
 * `--progress` (0 → 1 over the hero's height, `data-scroll-position=
 * "fold,end"`) and the layers read it in CSS, `--depth` included.
 *
 * This only does what CSS cannot:
 * - `--logo-scale`: as large as fits, so the logo and the title clear the
 *   row at the bottom of the hero.
 * - The swap with the nav's logo, once this one has shrunk to its size.
 */
export class Hero extends HTMLElement {
  private $logo: SVGSVGElement | null;
  private $title: HTMLElement | null;
  private $bottom: HTMLElement | null;
  private $navLogo: HTMLElement | null;

  private logoEnd = 1;

  constructor() {
    super();

    this.$logo = this.querySelector("[data-hero='logo']");
    this.$title = this.querySelector("[data-hero='title']");
    this.$bottom = this.querySelector("[data-hero='bottom']");
    this.$navLogo = document.querySelector("[data-nav='logo']");
  }

  /**
   * Lifecycle
   */
  connectedCallback() {
    this.onResize();

    events.on("resize", this.onResize);
    window.addEventListener("hero:progress", this.onProgress);
  }

  disconnectedCallback() {
    events.off("resize", this.onResize);
    window.removeEventListener("hero:progress", this.onProgress);
  }

  /**
   * Events
   */
  private onResize = () => {
    const scale = this.fitScale();

    this.style.setProperty("--logo-scale", String(scale));

    // The logo is drawn at max(1, scale × (1 − progress × speed)): it
    // reaches the nav's size at progress (1 − 1/scale) / speed.
    const speed = parseFloat(this.style.getPropertyValue("--logo-speed")) || 1;
    this.logoEnd = (1 - 1 / scale) / speed;

    this.render(parseFloat(this.style.getPropertyValue("--progress")) || 0);
  };

  private onProgress = (event: Event) => {
    const { target, progress } = (event as CustomEvent).detail;

    if (target === this) this.render(progress);
  };

  /**
   * Methods
   */
  // Layout boxes, not rects: they ignore the transforms the scroll puts on
  // these, so the fit is the same at any scroll position. The logo is an
  // <svg>, which has no offsetTop/offsetHeight: its computed top and height.
  private fitScale() {
    if (!this.$logo || !this.$title || !this.$bottom) return MAX_SCALE;

    const logo = getComputedStyle(this.$logo);
    const gap = GAP * responsive.fontSize;
    const room =
      this.$bottom.offsetTop -
      parseFloat(logo.top) -
      this.$title.offsetHeight -
      gap * 2;

    return clamp(1, MAX_SCALE, room / parseFloat(logo.height));
  }

  private render(progress: number) {
    const isLanded = progress >= this.logoEnd;

    this.$logo?.classList.toggle("invisible", isLanded);
    this.$navLogo?.classList.toggle("invisible", !isLanded);
  }
}

if (!customElements.get("c-hero")) {
  customElements.define("c-hero", Hero);
}
