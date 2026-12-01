import { events, type UpdateData } from "../../scripts/utils/events";
import { INTRO, reveal } from "../../scripts/utils/reveal";

type Theme = "dark" | "light";

/**
 * Matches the nav's colours to the section behind it: every section carries
 * `data-nav-theme="dark|light"` (its background), and the one under the
 * middle of the nav wins.
 */
export class Nav extends HTMLElement {
  private $sections: HTMLElement[] = [];
  private $reveals: HTMLElement[] = [];

  private lastScroll = -1;

  /**
   * Lifecycle
   */
  connectedCallback() {
    this.$sections = [
      ...document.querySelectorAll<HTMLElement>("[data-nav-theme]"),
    ];

    this.$reveals = [
      ...this.querySelectorAll<HTMLElement>("[data-nav='reveal']"),
    ];

    this.updateTheme();

    events.on("update", this.onUpdate);
    events.on("resize", this.updateTheme);
    events.on("page:revealed", this.reveal);
  }

  disconnectedCallback() {
    events.off("update", this.onUpdate);
    events.off("resize", this.updateTheme);
    events.off("page:revealed", this.reveal);
  }

  /**
   * Animations
   */
  // Drops in from above the screen, as one block, a beat after the
  // preloader's logo starts to land. The logo is not here: it stays hidden
  // until the hero's has shrunk to it.
  private reveal = () => {
    events.off("page:revealed", this.reveal);

    reveal(this.$reveals, { from: "top", delay: INTRO.nav, stagger: 0 });
  };

  /**
   * Events
   */
  private onUpdate = ({ scroll }: UpdateData) => {
    if (scroll === this.lastScroll) return;

    this.lastScroll = scroll;
    this.updateTheme();
  };

  /**
   * Methods
   */
  private updateTheme = () => {
    const y = this.offsetHeight / 2;

    const section = this.$sections.find((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return top <= y && bottom > y;
    });

    const theme = section?.dataset.navTheme as Theme | undefined;

    if (theme && theme !== this.dataset.theme) {
      this.dataset.theme = theme;
    }
  };
}

if (!customElements.get("c-nav")) {
  customElements.define("c-nav", Nav);
}
