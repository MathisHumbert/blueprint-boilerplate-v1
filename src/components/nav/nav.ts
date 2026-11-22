import { events, type UpdateData } from "../../scripts/utils/events";

type Theme = "dark" | "light";

/**
 * Matches the nav's colours to the section behind it: every section carries
 * `data-nav-theme="dark|light"` (its background), and the one under the
 * middle of the nav wins.
 */
export class Nav extends HTMLElement {
  private $sections: HTMLElement[] = [];

  private lastScroll = -1;

  /**
   * Lifecycle
   */
  connectedCallback() {
    this.$sections = [
      ...document.querySelectorAll<HTMLElement>("[data-nav-theme]"),
    ];

    this.updateTheme();

    events.on("update", this.onUpdate);
    events.on("resize", this.updateTheme);
  }

  disconnectedCallback() {
    events.off("update", this.onUpdate);
    events.off("resize", this.updateTheme);
  }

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
