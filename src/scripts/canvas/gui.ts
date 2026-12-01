import GUI from "lil-gui";

import { CONFIG, applyConfig } from "./Tower";
import type CanvasManager from ".";

/**
 * Dev only: tweaks the tower live. "Copy config" puts the values on the
 * clipboard, to paste back into CONFIG in Tower.ts — nothing is saved.
 */
export default function createGui(canvas: CanvasManager) {
  const gui = new GUI({ title: "Tower" });
  gui.onChange(applyConfig);

  const view = gui.addFolder("View");
  view.add(CONFIG.view, "azimuth", 0, 360, 0.5);
  view.add(CONFIG.view, "elevation", -90, 90, 0.5);
  view.add(CONFIG, "zoom", 0.25, 3, 0.01);

  const colors = gui.addFolder("Colors");
  colors.addColor(CONFIG, "light");
  colors.addColor(CONFIG, "shadow");
  colors.addColor(CONFIG, "line");
  colors.addColor(CONFIG, "lineOnly");

  const transition = gui.addFolder("Lines ↔ Opaque");
  transition.add(CONFIG.transition, "mix", 0, 1, 0.01);
  transition.add(CONFIG.transition, "mode", ["sweep", "fade"]);
  transition.add(CONFIG.transition, "direction", ["up", "down"]);
  transition.add(CONFIG.transition, "softness", 0, 0.3, 0.005);
  transition.add(CONFIG.transition, "smoothing", 0.5, 20, 0.1);
  transition.add(CONFIG.transition, "lineStyle", ["solid", "transparent"]);
  transition.add(CONFIG.transition, "ghostOpacity", 0, 1, 0.01);
  transition.add(CONFIG.transition, "lineWidth", 0.25, 4, 0.05);
  transition.add(CONFIG.transition, "ghostWidth", 0.25, 4, 0.05);

  const light = gui.addFolder("Light");
  light.add(CONFIG, "azimuth", -180, 180, 0.5);
  light.add(CONFIG, "elevation", -90, 90, 0.5);
  light.add(CONFIG, "threshold", 0, 1, 0.01);
  light.add(CONFIG, "midThreshold", 0, 1, 0.01);
  light.add(CONFIG, "midAmount", 0, 1, 0.01);
  light.add(CONFIG, "softness", 0, 0.5, 0.005);

  const fluid = gui.addFolder("Fluid hover");
  fluid.add(CONFIG.fluid, "enabled");
  fluid.add(CONFIG.fluid, "radius", 10, 400, 1);
  fluid.add(CONFIG.fluid, "minRadius", 0, 1, 0.01);
  fluid.add(CONFIG.fluid, "speed", 100, 3000, 10);
  fluid.add(CONFIG.fluid, "decay", 0.5, 0.995, 0.001);
  fluid.add(CONFIG.fluid, "advect", 0, 4, 0.05);
  fluid.add(CONFIG.fluid, "velocityDecay", 0.5, 0.99, 0.005);
  fluid.add(CONFIG.fluid, "wobble", 0, 5, 0.05);
  fluid.add(CONFIG.fluid, "edge", 0, 0.5, 0.005);
  fluid.add(CONFIG.fluid, "noise", 0, 1.5, 0.01);
  fluid.add(CONFIG.fluid, "noiseScale", 0.5, 15, 0.1);
  fluid.add(CONFIG.fluid, "xray", 0, 1, 0.01);
  fluid.add(CONFIG.fluid, "rim", 0, 0.3, 0.005);

  const build = gui.addFolder("Intro");
  build.add(CONFIG.build, "mode", ["build", "sweep"]);
  build.add(CONFIG.build, "duration", 0.5, 6, 0.1);
  build.add(CONFIG.build, "drop", 0, 2, 0.01);
  build.add(CONFIG.build, "spread", 0.5, 8, 0.1);
  build.add(CONFIG.build, "turn", -180, 180, 1);
  build.add(CONFIG.build, "scale", 0.5, 1.5, 0.01);
  build.add(CONFIG.build, "fade", 0, 3, 0.05);
  build.add(CONFIG.build, "sweep", 0.3, 6, 0.1);
  build.add({ Replay: canvas.reveal }, "Replay");

  const motion = gui.addFolder("Pointer & scroll");
  motion.add(CONFIG.pointer, "yaw", 0, 30, 0.5);
  motion.add(CONFIG.pointer, "pitch", 0, 30, 0.5);
  motion.add(CONFIG.pointer, "smoothing", 0.5, 20, 0.1);
  motion.add(CONFIG.scroll, "x", -90, 90, 1).name("scroll x");
  motion.add(CONFIG.scroll, "y", -180, 180, 1).name("scroll y");
  motion.add(CONFIG.scroll, "z", -90, 90, 1).name("scroll z");

  const float = gui.addFolder("Float").close();
  float.add(CONFIG.float, "amp", 0, 0.3, 0.001);
  float.add(CONFIG.float, "speed", 0, 5, 0.01);
  float.add(CONFIG.float, "tilt", 0, 0.3, 0.001);

  gui.add(
    {
      "Copy config": () => {
        const { model, drawers, edgeAngle, ...values } = CONFIG;
        navigator.clipboard
          .writeText(JSON.stringify(values, null, 2))
          .catch((error) => console.error("[gui]", error));
      },
    },
    "Copy config",
  );
}
