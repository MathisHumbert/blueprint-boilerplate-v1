// @ts-check
import { defineConfig } from "astro/config";

import sitemap from "@astrojs/sitemap";

import tailwindcss from "@tailwindcss/vite";

const SITE_URL = "https://astro-creative-boilerplate.vercel.app";

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,

  output: "static",

  server: {
    port: 3000,
  },

  integrations: [sitemap()],

  vite: {
    plugins: [tailwindcss()],
  },
});
