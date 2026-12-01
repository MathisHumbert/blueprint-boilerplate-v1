import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

import { device } from "../classes/Device";
import { responsive } from "../classes/Responsive";
import { expoOut } from "./easing";

gsap.registerPlugin(SplitText);

// What the page shows once the preloader hands over (`page:revealed`): each
// block slides DISTANCE rem into place. Lines slide inside their own mask, so
// they need no fade; blocks without one can fade in too.
export const REVEAL = {
  distance: 7.5,
  duration: 1.2,
  ease: expoOut,
  stagger: 0.08,
};

// The first load's sequence, in s after the hand-over (`page:revealed`, the
// preloader's logo starting to land): top to bottom, left to right. Each
// block runs REVEAL.duration; the tower runs its own (CONFIG.build in
// Tower.ts).
export const INTRO = {
  nav: 0.1, // top, as one block
  title: 0.2, // under the logo, left
  tower: 0.25, // centre
  buttons: 0.35, // bottom left, REVEAL.stagger apart
  badge: 0.55, // bottom right, last
};

export function reveal(
  targets: gsap.TweenTarget,
  {
    from = "bottom",
    delay = 0,
    stagger = REVEAL.stagger,
    fade = false,
  }: {
    from?: "top" | "bottom";
    delay?: number;
    stagger?: number;
    fade?: boolean;
  } = {},
) {
  const s = device.reducedMotion ? 0 : 1;
  const distance = REVEAL.distance * responsive.fontSize;

  // gsap `y` is a transform: it adds to a `translate` the classes own.
  return gsap.from(targets, {
    y: `${from === "top" ? "-=" : "+="}${distance}`,
    ...(fade && { opacity: 0 }),
    duration: REVEAL.duration * s,
    delay: delay * s,
    stagger: stagger * s,
    ease: REVEAL.ease,
    clearProps: fade ? "transform,opacity" : "transform",
  });
}

// Lines in their masks, for `reveal()`. autoSplit re-splits on resize and
// font load; the lines' tweens are only needed once, so that is safe.
export function splitLines(element: HTMLElement) {
  return SplitText.create(element, {
    type: "lines",
    mask: "lines",
    autoSplit: true,
  });
}
