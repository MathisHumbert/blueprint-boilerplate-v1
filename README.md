# Astro Creative Boilerplate

A stripped, fully static one-page landing: Astro 7, Tailwind v4, GSAP and Locomotive Scroll,
with the SEO head, structured data, sitemap, `robots.txt` and `llms.txt` already wired.

No CMS, no environment variables, no server. Content lives in the code.

## Run it

```sh
npm install
npm run dev     # http://localhost:3000
```

The home page renders a placeholder hero. The nav and the footer hide themselves while
they have nothing to show; fill `nav` or any `footer` field in `src/lib/site.ts` and they
appear.

## Commands

| Command           | Action                                        |
| :---------------- | :-------------------------------------------- |
| `npm run dev`     | Dev server on `localhost:3000`                |
| `npm run build`   | Static build to `dist/`                       |
| `npm run preview` | Serve `dist/` locally                         |
| `npx astro check` | Type-check `.astro` and `.ts` files           |
| `npm run format`  | Prettier over the repo (`format:check` in CI) |

## Project structure

```text
src/
├── components/         seo.astro, json-ld.astro, nav, footer, modal, video…
├── icons/              SVG files, imported as components
├── layouts/            layout.astro (nav, footer, head, theme)
├── lib/
│   ├── site.ts         global content: identity, nav, footer, default SEO
│   └── seo/
│       ├── meta.ts         buildMeta() — every tag the head renders
│       ├── json-ld.ts      buildGraph() — the schema.org @graph
│       ├── llms.ts         the llms.txt serializer
│       └── constants.ts    lang, locale, OG size, author, theme colour
├── pages/
│   ├── index.astro     the landing
│   ├── robots.txt.ts   AI crawlers allowed
│   └── llms.txt.ts     the AI index, built from SITE
└── scripts/            app runtime: Scroll, Preloader, AnimationManager, Device
```

## Content

**Global content** goes in `SITE` (`src/lib/site.ts`): the site name and description, the
default OG image, the identity used by the structured data, the nav and the footer.

**The landing** is `src/pages/index.astro`. It can override the default SEO:

```astro
<Layout seo={{ title: "Studio", description: "What we do." }}>
  <section id="about">…</section>
</Layout>
```

There is no client-side routing (swup is gone): nav links point at anchors in the landing,
or at external sites. Images and videos go in `public/` (or a CDN) and are referenced by
path.

## Deploying

`npm run build` produces a plain static site in `dist/`. On Vercel, import the repo: Astro
is detected and nothing needs configuring. Set the production URL in `SITE_URL`
(`astro.config.mjs`) — the canonical URLs, the sitemap and the JSON-LD are built from it.

## SEO, structured data and llms.txt

Every page gets a full head — title, description, canonical, Open Graph, Twitter card,
`robots` — and a schema.org `@graph` (`WebSite`, `WebPage`, plus `Person` or
`Organization` when `SITE.identity` is set). `/sitemap-index.xml`, `/robots.txt` and
`/llms.txt` are generated at build time. Details in [AGENTS.md](AGENTS.md#seo-json-ld-and-llmstxt).

## Modal

A generic overlay in `src/components/modal/`. It wraps anything — a menu, a cart, a filter
panel — and **the content inside owns the height, position, background and padding**. The
component only supplies the dialog, the clip-path animation, the smooth scroll and the
accessibility.

```astro
<Modal name="menu" labelledby="menu-title">
  <div class="p-grid flex min-h-dvh flex-col bg-black text-white">
    <h2 id="menu-title">Menu</h2>
    <button type="button" data-modal-close>Close</button>
  </div>
</Modal>
```

```html
<button data-modal-open="menu">Menu</button>
```

That is the whole API. `nav.astro` uses it as the mobile menu.

It is a native `<dialog>` opened with `showModal()`, so focus is contained and returned to
the trigger, the page behind is genuinely inert, and Esc works — no `focus-trap`
dependency. Each modal has its own Lenis instance for scrolling inside, and the page behind
is frozen while it is open. Reasoning and the full API are in
[AGENTS.md](AGENTS.md#modal).

## Icons

SVG files in `src/icons/`, imported as components. This is Astro's own SVG support — no
dependency, nothing to configure:

```astro
---
import ArrowRight from "../icons/arrow-right.svg";
---

<ArrowRight class="w-16" aria-hidden="true" />
```

The SVG is inlined, so it inherits the text colour through `stroke="currentColor"` and CSS
or GSAP can animate individual paths. Any attribute you pass lands on the `<svg>`.

Three ship as working examples: `plus.svg` in the accordion, `arrow-right.svg` in the
footer and on the work page (rotated 180°, rather than a second file), and
`arrow-up-right.svg` for external links.

Drawing conventions and the case for `astro-icon` instead are in
[AGENTS.md](AGENTS.md#icons).

## Preloader

`src/scripts/classes/Preloader.ts` holds the page back until the assets you name are ready.

| Option   | Default              | Waits for                                                                 |
| :------- | :------------------- | :------------------------------------------------------------------------ |
| `images` | `true`               | every `<img>` not `loading="lazy"` — a lazy one never loads out of view   |
| `fonts`  | `true` \| `string[]` | each family via `FontFaceObserver` — `["Satoshi"]` unless you pass a list |
| `videos` | `false`              | `canplay` on every `video[data-src]` in the first viewport                |
| `tower`  | `true`               | the tower's GLB model, when a `[data-tower]` is on the page and WebGL runs |

`fonts` doubles as its own list, so **add a family there whenever you add one to
`public/fonts`** or the page reveals before it has swapped in.

`videos` is off by default because preloading would undo the lazy-loading the video block
relies on. Turn it on when a page opens on a video.

Two places to pass options, the second overriding the first:

```ts
new Preloader({ fonts: ["Satoshi", "Editorial"] }); // defaults, src/scripts/index.ts
this.preloader.preloadPage({ videos: true }); // first load only
```

Two further options rarely need touching: `webComponents` and `timeout`. Details in
[AGENTS.md](AGENTS.md#preloader).

## Going deeper

[DETAILED_README.md](DETAILED_README.md) is the long version: how a page renders, the
front-end runtime, styling, and the reasoning behind the decisions that are not obvious
from the code. [AGENTS.md](AGENTS.md) holds the rules and checklists.
