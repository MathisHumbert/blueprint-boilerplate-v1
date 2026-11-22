import GUI from "lil-gui";

import { CONFIG, applyConfig } from "./Tower";

/**
 * Dev only: tweaks the tower live. "Copy config" puts the values on the
 * clipboard, to paste back into CONFIG in Tower.ts — nothing is saved.
 */
export default function createGui() {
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

  const light = gui.addFolder("Light");
  light.add(CONFIG, "azimuth", -180, 180, 0.5);
  light.add(CONFIG, "elevation", -90, 90, 0.5);
  light.add(CONFIG, "threshold", 0, 1, 0.01);
  light.add(CONFIG, "midThreshold", 0, 1, 0.01);
  light.add(CONFIG, "midAmount", 0, 1, 0.01);
  light.add(CONFIG, "softness", 0, 0.5, 0.005);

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
