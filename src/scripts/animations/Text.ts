import { SplitText } from "gsap/SplitText";

export default class Text {
  private element: HTMLElement;
  private splitText: SplitText | null = null;

  constructor({ element }: { element: HTMLElement }) {
    this.element = element;
  }

  create() {
    const delay = this.element.dataset.delay ?? "0";

    // SplitText collapses white space by default, line breaks included: an
    // element that keeps them (whitespace-pre-line and the like) lost them.
    const keepsBreaks = getComputedStyle(this.element).whiteSpace.startsWith(
      "pre",
    );

    this.splitText = SplitText.create(this.element, {
      type: "lines",
      mask: "lines",
      autoSplit: true,
      reduceWhiteSpace: !keepsBreaks,
      wordsClass: "indent-0",
      onSplit: (self) => {
        (self.lines as HTMLElement[]).forEach((line, index) => {
          line.style.setProperty("--index", String(index));
          line.style.setProperty("--delay", `${delay}s`);

          if (index > 0) {
            line.style.textIndent = "0";
          }
        });
      },
    });
  }

  destroy() {
    this.splitText?.revert();
  }
}
