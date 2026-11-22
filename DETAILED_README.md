# Detailed README

The long version. [README.md](README.md) gets you running; [AGENTS.md](AGENTS.md) holds the
rules and the step-by-step checklists. This file explains **how the pieces fit and why they
are built this way** — read it once, then use the other two as reference.

- [The three documents](#the-three-documents)
- [Rendering one page, end to end](#rendering-one-page-end-to-end)
- [The SEO layer](#the-seo-layer)
- [The front-end runtime](#the-front-end-runtime)
- [Styling](#styling)
- [Conventions](#conventions)
- [Decisions worth knowing](#decisions-worth-knowing)

## The three documents

| File                 | Audience                   | Contains                           |
| :------------------- | :------------------------- | :--------------------------------- |
| `README.md`          | you, on day one            | setup, commands, where things go   |
| `DETAILED_README.md` | you, wanting to understand | architecture, data flow, reasoning |
| `AGENTS.md`          | an agent, or you mid-task  | rules, gotchas, ordered checklists |

They cross-link rather than repeat. When a rule appears in two of them, `AGENTS.md` is the
one to trust — it sits next to the code that enforces it.

## Rendering one page, end to end

Everything happens at build time: `output: "static"`, no adapter, so every route is
written to `dist/` once and served as a file.

**1. The landing passes its SEO.**

```astro
<Layout seo={{ title: "Studio" }} />
```

`seo` overrides the defaults in `SITE`.

**2. The layout builds the head** from the page's props and `SITE`:

- `buildMeta()` merges the page `seo` over `SITE`, takes the site root as canonical,
  resolves the OG image against the site URL, and extracts a Twitter handle from `sameAs`.
- `buildGraph()` assembles the schema.org `@graph` from the same inputs.

**3. The body renders.** The layout emits the preloader (if `SITE.showPreloader`), the nav, then the scroll containers, then `<slot />`. One thing to know:
**the DOM differs between dev and production.**

```astro
{
  isDev ? (
    <main class="content">
      <div class="page">
        <slot />
      </div>
    </main>
  ) : (
    <div id="scroll-wrapper">
      <div id="scroll-content"> … </div>
    </div>
  )
}
```

In dev the page scrolls natively; in production it scrolls inside `#scroll-wrapper`. That
split exists so the dev experience stays simple, but it means smooth-scroll behaviour is
one of the few things you cannot fully trust in dev — check it with `npm run build && npm
run preview`.

## The SEO layer

`src/lib/seo/` contains no fetching. Every function takes data and returns a value, which
is what lets the layout and the text endpoints share the same builders.

```
constants.ts      lang, locale, OG size, author, theme colour
meta.ts           buildMeta()  → the flat object seo.astro renders
json-ld.ts        buildGraph() → the schema.org @graph
llms.ts           renderLlmsIndex()
text-endpoint.ts  originOf(), textResponse()
```

**The graph** cross-references nodes by absolute `@id` with a fragment, so a crawler
merging several pages sees one entity:

| `@id`                 | Node                                           |
| :-------------------- | :--------------------------------------------- |
| `<site>/#identity`    | `Organization` or `Person`                     |
| `<site>/#website`     | `WebSite`, `publisher` → `#identity`           |
| `<canonical>#webpage` | `WebPage`, or `ProfilePage` on a person's home |

The fragment is `#identity`, not `#person` or `#organization`, so references survive
flipping `entityType`.

**`aiContent.sections` is generic.** One list of `{ title, items[] }` rather than named
`expertise` / `awards` fields — a studio fills _Services_, a portfolio fills _Expertise_.
Two title groups are also read by the structured data, case-insensitively:
`expertise`/`services`/`skills` → `knowsAbout`, `awards`/`award`/`recognition` → `award`.

**Escape before `set:html`.** `json-ld.astro` does
`JSON.stringify(graph).replace(/</g, "\\u003c")`. `set:html` performs no escaping, so a
string containing `</script>` would break out of the tag.

## The front-end runtime

`src/scripts/index.ts` boots one `App`. The order matters:

```
Scroll.init()            Locomotive/Lenis created but stopped
new Preloader()
new AnimationManager()
preloader.preloadPage()
                         ↓ on "page:loaded"
animationManager.create()
await nextFrame()
await <c-preloader>?.play()
html.is-ready
Scroll.start()
```

`is-ready` is the gate: the stylesheet keeps `html { pointer-events: none }` and
`.site { opacity: 0 }` until then, and flips `#scroll-wrapper` from
`position: fixed; overflow: hidden` to `position: relative; overflow-y: scroll`. So the page
is visually and interactively locked until the preloader is done, with no JavaScript
guarding it.

**Scroll** wraps Locomotive Scroll v5 (Lenis underneath) with `autoStart: false` and a
custom ticker so Lenis renders on GSAP's clock rather than its own `requestAnimationFrame` —
one loop, no drift between scroll and tweens. Its wrapper is `window` in dev and
`#scroll-wrapper` in production, matching the layout's two DOM shapes.

**Gsap** registers the plugins, sets `ease: "none"` as the default and disables lag
smoothing, then — in production only — installs a `scrollerProxy` so ScrollTrigger reads
positions from Lenis instead of the window, and makes `#scroll-wrapper` the default
scroller. In dev none of that is needed because the window _is_ the scroller.

**Device** detects phone/tablet/desktop from the user agent (including the iPadOS
`Macintosh` + `maxTouchPoints` case), exposes `isWebkit` and `isAppBrowser`, and tracks two
media queries: `prefers-reduced-motion` and `hover: none`. It emits `device:motion` when the
motion preference changes at runtime, which is what lets a component react without polling.

**AnimationManager** is deliberately thin: it finds `[data-animation="text"]`, builds a
`Text` or `Link` animation for each. Blocks that animate themselves do it in their own web component instead.

**The event bus** (`src/scripts/utils/events.ts`) is a typed emitter with an explicit
`AppEvents` map — `resize`, `update`, `lenis`, `page:loaded`, `page:revealed`,
`device:motion`, `menu:open`, `menu:close`. Declaring the payload types there means a typo
in an event name is a compile error, unlike `addEventListener`.

**Web components** are the unit of interactivity. A block that needs behaviour ships
`<c-name>` plus a `name.ts` next to its `.astro`, and the component registers itself. Two
consequences worth stating: it cleans up in `disconnectedCallback`, so removing one cannot leak
listeners or ScrollTriggers; and the Preloader can await
`:not(:defined)` to know when interactivity is actually ready.

## Styling

Tailwind v4, configured in CSS rather than a config file.

**The rem trick.** `html` gets

```css
font-size: min(calc(100vw / var(--sizes-mobile) * 10), 12px);
```

so `1rem` scales with the viewport up to a ceiling, with a separate `--sizes-desktop` above
the `md` breakpoint. Every spacing token is therefore fluid without a single `clamp()` in
component code — `py-96` means 96 design units, not 96 pixels.

**The z-index scale** is two-part, in `src/styles/tailwind.css`:

```css
--z-index-below: -1;
--z-index-base: 0;
--z-index-above: 1;
--z-index-canvas: 2;
--z-index-content: 3;
--z-index-navigation: 4;
--z-index-menu: 5;
--z-index-preloader: 6;
--z-index-grid: 7;
```

The first three are the local vocabulary for stacking inside a component; the named layers
are global and ordered, so a new overlay slots in by name rather than by inventing a number.

## Conventions

**Comments.** Code under `src/` carries few explanatory comments — naming and this document
do the work.

**Inline `if`.** No braceless `if` unless the body is exactly `return;`.

**Language.** Code, comments and documentation in English, whatever language the
conversation happens in.

**Web components** are named `c-*` and live next to the `.astro` that uses them.

## Decisions worth knowing

**One page, no CMS, no swup.** Content lives in `src/lib/site.ts` and
`src/pages/index.astro`. Page transitions only earn their weight once there are pages to
transition between.

**The canonical is the site root.** There is one page, so nothing to derive.

**Dev and production render different DOM.** The smooth-scroll wrapper only exists in
production. It keeps dev simple and fast, at the cost of scroll behaviour being the one
thing you must check in a real build.
