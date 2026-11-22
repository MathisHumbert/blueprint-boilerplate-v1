## Orientation

This file holds the rules and checklists. Two companions:
[README.md](README.md) for setup, [DETAILED_README.md](DETAILED_README.md) for how the
pieces fit and why. When a rule appears in more than one, this file is the one to trust.

## A static landing page

One page, no CMS, no client-side routing. `output: "static"`, no adapter, no environment
variables: the build writes `dist/index.html` plus `sitemap`, `robots.txt` and `llms.txt`,
which any static host can serve — Vercel detects Astro and needs no configuration.

Content lives in two places:

- **Global content** — name, description, default OG image, identity, nav, footer — in
  `SITE`, `src/lib/site.ts`.
- **The landing itself** — `src/pages/index.astro`.

There is no swup: links do full page loads, and the runtime boots once. Nav links are meant
to be anchors (`#about`) into the landing. Do not add `export const prerender = false`:
there is no adapter to run it.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

`npm run build` writes `dist/`; `npm run preview` serves it.

## The chrome hides itself when it has nothing to show

`layout.astro` computes two flags and renders neither component otherwise, so the starter
page is the hero alone:

```ts
const hasNav = SITE.nav.length > 0;

const hasFooter =
  showFooter &&
  Boolean(
    footer.heading ||
    footer.copyright ||
    footer.links.length ||
    footer.socials.length,
  );
```

Hiding the nav also removes the menu, since the `Modal` lives inside `nav.astro`. Passing
`showFooter={false}` to `Layout` hides the footer however much content it holds.

## SEO, JSON-LD and llms.txt

`src/lib/seo/` holds everything. Nothing in it fetches: each function takes data and
returns a value.

| File               | Exports                                                    |
| :----------------- | :--------------------------------------------------------- |
| `meta.ts`          | `buildMeta()` → the flat object `seo.astro` renders        |
| `json-ld.ts`       | `buildGraph()` → the schema.org `@graph`                   |
| `llms.ts`          | `renderLlmsIndex()`                                        |
| `constants.ts`     | lang, locale, OG size, author, theme colour                |
| `text-endpoint.ts` | `originOf()`, `textResponse()` — shared by the text routes |

`layout.astro` builds both from its `seo` prop merged over `SITE`. The canonical is the site
root. The `WebPage` node becomes a `ProfilePage` when `SITE.identity.entityType` is
`person`.

**Escape before `set:html`.** `json-ld.astro` does
`JSON.stringify(graph).replace(/</g, "\\u003c")`. `set:html` does no escaping, so any
string containing `</script>` would break out of the tag.

`SITE.aiContent.sections` is one list of `{ title, items[] }`. Two title groups are read by
`json-ld.ts` case-insensitively — `expertise`/`services`/`skills` → `knowsAbout`,
`awards`/`award`/`recognition` → `award`. Everything else only reaches `/llms.txt`.

Going back to several pages means bringing back a route-aware canonical (trailing slash on
everything but the root, to match the sitemap) and a page list for `llms.txt`.

## Video

`src/components/video/video.astro` is the media: `<c-video>` + `<video>`, scroll-driven
playback, nothing about layout. Wrap it in whatever figure or section the page needs:

```astro
---
import Video from "../components/video/video.astro";
---

<Video
  src="/videos/intro.mp4"
  poster="/videos/intro.jpg"
  width={1920}
  height={1080}
  autoplay
  loop
  class="h-full w-full object-cover"
/>
```

`src` is a path under `public/` or an absolute CDN URL. It emits `width`/`height` so the
browser reserves the space, and falls back to an inline `aspect-ratio` only when those are
absent. It owns the `import("./video")` side effect, so the custom element is registered
once however many videos a page holds.

Playback is driven by Locomotive, not by an `IntersectionObserver`: `data-scroll-call`
fires `video:inview` on `window`, and each `c-video` filters on `detail.target === this`.
`preload="none"` plus `data-src` means nothing is fetched until the video is in view, which
is why the Preloader's `videos` option has to attach `src` itself.

## Modal

`src/components/modal/` is a generic overlay. It wraps anything, and **the slotted content
owns every visual decision** — height, position, background, padding. The component only
provides the dialog, the animation, the scroll and the accessibility.

```astro
<Modal name="menu" labelledby="menu-title">
  <div class="p-grid flex min-h-dvh flex-col bg-black text-white">
    <h2 id="menu-title">Menu</h2>
    <button type="button" data-modal-close>Close</button>
  </div>
</Modal>
```

| Prop         | Role                                                   |
| :----------- | :----------------------------------------------------- |
| `name`       | the address used to open and close it                  |
| `labelledby` | id of a heading inside — preferred                     |
| `label`      | literal `aria-label`, when there is no visible heading |
| `class`      | extra classes on the `<dialog>` itself                 |

### Opening and closing

Three ways, all equivalent:

```html
<button data-modal-open="menu">Menu</button>
<!-- delegated, any depth -->
<button data-modal-close>Close</button>
<!-- anywhere inside -->
```

```ts
events.emit("modal:open", { name: "menu" });
events.emit("modal:close", { name: "menu" });
```

```ts
document.querySelector<Modal>('c-modal[data-name="menu"]')?.toggle();
```

The open trigger is bound by **delegation on `document`**, so triggers added later keep
working. It emits `modal:opened` and `modal:closed` when the animation
finishes, for anything that needs to react.

### Why a native `<dialog>`

The reference implementation used `focus-trap` on a `<div>`. `<dialog>` + `showModal()`
gives more, with no dependency:

- focus is contained, and **returned to the trigger** on `close()`
- the rest of the page becomes genuinely **inert** — a focus trap only blocks Tab, it does
  not stop a screen reader's virtual cursor reaching the background
- Esc is handled by the browser
- it renders in the **top layer**, so it cannot be clipped by an ancestor or lose a z-index
  fight — which matters here, since the page scrolls inside `#scroll-wrapper`
- `aria-modal` is implied

The one thing it costs is the `cancel` event: Esc would close the dialog instantly and skip
the exit animation, so the component calls `preventDefault()` and runs its own close.

```ts
onCancel = (event: Event) => {
  event.preventDefault();
  this.close();
};
```

Styling has to undo the browser defaults — `<dialog>` ships centred, `width: fit-content`,
with a border, padding and a white background. That reset is a Tailwind class list on the
element, like everywhere else in this repo; **no component here uses a `<style>` block**.
The scrollbar hiding reuses the existing `scroll-wrapper` utility from
`src/styles/tailwind/helpers.css` rather than repeating the rules.

`::backdrop` goes through Tailwind's `backdrop:` variant, transparent by default and opt-in
per instance:

```astro
<Modal
  name="cart"
  label="Cart"
  class="…"
  style="--modal-backdrop: rgb(0 0 0 / 0.5)"
/>
```

### Animation and scroll

A clip-path wipe, matching the reference: `inset(0% 0% 100% 0%)` → `inset(0)`, `expo.out`,
0.9s in and 0.6s out, with the duration dropped to 0 under `prefers-reduced-motion`. The
clip is **set before `showModal()`**, or the panel flashes at full size for a frame.

Each modal owns its own Lenis instance for the panel, with `autoRaf: false`, driven from the
app's ticker like everything else:

```ts
onUpdate = ({ time }: { time: number }) => {
  if (this.isOpen) this.lenis?.raf(time);
};
```

It only advances while open, so a closed modal costs nothing per frame. Two calls matter on
open: `lenis.resize()`, because the wrapper had no dimensions while `display` was `none`,
and `scrollTo(0, { immediate: true })` so reopening starts at the top.

The page behind is frozen with `Scroll.stop()` and released with `Scroll.resume()` —
`resume()` exists precisely for this: `Scroll.start()` also calls `loco.resize()` and
`ScrollTrigger.refresh()`, which is far too heavy to run every time an overlay closes.

`overscroll-behavior: contain` on the scroll wrapper stops a touch scroll chaining to the
page behind.

Lenis drives real `scrollTop` rather than a transform, so `position: sticky` works inside
the panel. **Use it for the close affordance** whenever the content is taller than the
viewport — `nav.astro` does. A close button that scrolls out of reach leaves Esc as the only
way out, which is not enough on a touch device.

The menu example sets `min-h-[150dvh]` deliberately, so the scroll is visible in a fresh
clone. Drop it on a real project.

### Adding a second one

Nothing to change. Give it another `name`, point a trigger at it, and style its content.
Several modals can coexist; each listens only for its own name.

## Icons

`src/icons/` holds SVG files, imported as components. This is Astro's own SVG support
(stable since 5.7) — no integration, no dependency, nothing in `astro.config.mjs`:

```astro
---
import ArrowRight from "../icons/arrow-right.svg";
---

<ArrowRight class="w-16" aria-hidden="true" />
```

The file is **inlined** into the HTML with its `xmlns` stripped, and every attribute you
pass lands on the `<svg>`. Props are typed as `SVGAttributes`, so `astro check` catches a
typo. There is no `size` prop — that was the experimental API; use `class` or
`width`/`height`.

Three icons ship as examples, each showing one thing:

| Icon                 | Used by                             | Shows                                                                                         |
| :------------------- | :---------------------------------- | :-------------------------------------------------------------------------------------------- |
| `plus.svg`           | `accordion.astro`                   | state-driven transform — `group-data-[state=open]:rotate-45` turns it into a cross            |
| `arrow-right.svg`    | `footer.astro`, `work/[slug].astro` | one file, two directions: the work page adds `rotate-180` rather than shipping a second asset |
| `arrow-up-right.svg` | `footer.astro` socials              | the external-link convention                                                                  |

### Writing one

Keep the set visually coherent, because these are inline and inherit their surroundings:

- `viewBox="0 0 24 24"`, no `width`/`height` in the file — let the class size it
- `stroke="currentColor"` and `fill="none"`, so the icon follows the text colour and the
  light/dark theme with no extra work
- `stroke-width="1.5"`, `stroke-linecap`/`stroke-linejoin` `round`
- no `id`, no `<style>`, no hardcoded colour — an inlined `id` repeated on a page is
  invalid HTML

Add `aria-hidden="true"` whenever the icon sits next to a text label, which is every
case here. An icon that is the _only_ content of a link needs a label on the link
instead.

Because the markup is inline, CSS and GSAP can target individual paths — that is the
reason to prefer this over a sprite or an `<img>` in a motion-driven project.

### When to reach for astro-icon instead

One case: you want Iconify's catalogue by name (`<Icon name="mdi:arrow-right" />`) without
keeping files. Useful for a dashboard, rarely for a bespoke site where the icons come from
the designer. If you do add it, note that its docs recommend configuring `include` for
server output — and every page here is server-rendered, so without it the build bundles
every icon in the set. The two can coexist; the native import keeps working.

Vite also emits each SVG to `_astro/` alongside the inlined copy. They are a few hundred
bytes each and never requested.

## Preloader

`src/scripts/classes/Preloader.ts` holds the page back until the assets it is told to
wait for are ready.

### The content options

| Option   | Default              | Waits for                                                                    |
| :------- | :------------------- | :--------------------------------------------------------------------------- |
| `images` | `true`               | every `<img>` not `loading="lazy"` — a lazy one out of view never loads      |
| `fonts`  | `true` \| `string[]` | each family, via `FontFaceObserver` — `["Satoshi"]` unless you pass an array |
| `videos` | `false`              | `canplay` on every `video[data-src]` inside the first viewport               |
| `tower`  | `true`               | the tower's GLB model (`loadModel()` in `Tower.ts`) — no-op without `[data-tower]` or WebGL |

`fonts` doubles as its own list: `true` uses `DEFAULT_FONTS`, an array replaces it.
Add a family there whenever you add one to `public/fonts`, or the page reveals before
it has swapped in.

`videos` is off by default, because preloading them would undo the lazy-loading the
video block relies on. Turn it on when a page opens on a video and the first frame has
to be there. It only touches videos already in the first viewport — those further down
stay lazy — and it attaches `src` itself, so `c-video` finds the source in place and
does not fetch twice.

### Passing them

Two places, the second overriding the first:

```ts
// 1. defaults for every load, in src/scripts/index.ts
new Preloader({ fonts: ["Satoshi", "Editorial"] });

// 2. first load only
this.preloader.preloadPage({ videos: true });
```

Two more options exist and rarely need touching: `webComponents` (`true`, awaits every
`:not(:defined)` tag) and `timeout` (`5000`, the ceiling for fonts, videos, the tower and web
components — images are not raced).

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
