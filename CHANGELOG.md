# Changelog

Notable changes to `@particle-academy/fancy-3d`.

**BREAKING** marks anything that can stop working on upgrade. This package is
pre-1.0, so breaking changes land in MINOR releases — read those entries before
upgrading.

> Entries below **1.0** were reconstructed from git history when this file was
> introduced, so they summarise commit subjects rather than consumer impact.
> Everything from the next release onward is written by hand, in the same commit
> as the change.

---

## [Unreleased]

## [0.9.0] - 2026-12-26

### Changed

- **Screens, edge markers and the accent read the kit's `--fancy-*` tokens.** 0.8.0 left them fixed. A screen widget is dark in either theme, so it reads `--fancy-p-neutral-950` (bezel), `--fancy-surface-dark` (panel), `--fancy-text-dark`, `--fancy-text-muted-dark` and `--fancy-text-faint-dark` (text), and `--fancy-p-success-500` / `--fancy-p-neutral-600` (light). Edge markers read `--fancy-p-neutral-500`. The accent (selection ring, primary button, default chart line) reads `--fancy-p-accent-400`, `-500` and `-600`, still indigo by default. The DOM and painted widgets read the same tokens; a painted screen reads them at the document root. Text on the accent and on a colour you pass in stays fixed. **What to do:** normally nothing. With no token set every colour is the same, in light and dark. If your app already sets these tokens, look at a scene once after upgrading. `SCENE_PALETTES` is unchanged; code that reads `SCENE_PALETTE_TOKENS[mode].accent` now gets a `var()` string.

## [0.8.0] - 2026-12-25

### Added

- **Scene palettes follow the kit tokens.** `SCENE_PALETTE_TOKENS` (new export) writes each palette colour as the react-fancy token whose role it plays, with its old colour as the fallback. `scenePalette(theme, el)` resolves them against the tokens in scope at `el`, so a host that sets `--fancy-surface` repaints painted widgets the way it repaints DOM cards. `paintWidget` with an explicit `"light"` / `"dark"` resolves them from the document root. **Nothing to do:** `SCENE_PALETTES` is unchanged, and with no token set so is every colour. Two details: `scenePalette` now returns a new object on every call, so memoise it if you use it as an effect dependency; and code that reads `SCENE_PALETTES` directly keeps the static colours until it switches to `scenePalette`.
- **`resolveTokenColor` and `tokenFallback` are exported**, for an engine adapter that needs a plain colour from a `var(--fancy-token,#hex)` string.

### Changed

- **Colours read the kit-wide `--fancy-*` tokens.** The Tailwind palette classes in this package now read react-fancy's semantic roles (`--fancy-text-muted`, `--fancy-border-dark`, ...) or its `--fancy-p-*` primitives, and fall back to the exact colour they painted before. **What you have to do:** normally nothing. With no token set, the only colours that change are the ones listed under Fixed. If your app already sets `--fancy-*` tokens for react-fancy, this package now follows them too, so look at it once after upgrading. Panels and the text on them move together: cards, the canvas controls, the minimap, table rows, kanban cards and form inputs all read a surface token and a text token. **What stays fixed, because it is scene content:** a screen widget (its bezel, panel and text), the canvas dot grid, edge markers, the indigo accent and selection ring, and text drawn on a colour you pass in.

### Fixed

- **Muted labels are readable in dark mode.** With no `--fancy-text-muted-dark` set, widget and canvas labels were zinc-500 (3.7:1 on zinc-900); they are now zinc-400 (6.7:1), react-fancy's own value for that token. Nothing to do.
- **An invalid colour in a token gives the fallback, not black.** `resolveTokenColor`, which painted widgets use, painted black when a `--fancy-*` token held something that is not a colour (a typo, for example). It now returns the token's fallback. Nothing to do.

### Security

- The kit-token spec parser (`var(--token,fallback)`) added in this unreleased cycle used one regex that backtracked catastrophically on a long run of spaces followed by another character (CodeQL js/polynomial-redos; 5,000 spaces took 78 s). It is now parsed by hand in linear time, with a test that fails against the old pattern. It never reached a release, so no consumer needs to do anything.
- Patch the cross-spawn development dependency tree for GHSA-ghv9-86vm-4v8m on Windows; the published package is unchanged.
- Patch the Vite development dependency tree for GHSA-p4f5-76q4-ffq7; dev-server only; the published package is unchanged.
- Patch the parse5, semver and zod development dependencies; the published package is unchanged.

## [0.7.1] - 2026-11-28

### Fixed

- **An agent's full-screen request no longer makes Chrome warn in the console.**
  A request with no user gesture (an agent through a handle, a timer) still
  called `requestFullscreen()`, which the browser refuses, and Chrome logged
  "API can only be initiated by a user gesture" on every such request before
  the view fell back to expanded. `useFullscreen` now checks
  `navigator.userActivation.isActive` first (feature-detected) and goes
  straight to expanded when there is no gesture. A real click still gets the
  browser's native full screen, and a browser without `navigator.userActivation`
  asks the API as before. Nothing to do on upgrade.

## [0.7.0] - 2026-11-28

### Added

- **Full screen for every viewer, in one place: `@particle-academy/fancy-3d/fullscreen`**
  (also on the root entry). `useFullscreen(ref, options)` full-screens the
  viewer's ROOT container, not the bare canvas, so the controls overlay,
  labels, breadcrumbs and anything else rendered inside it come along. It uses
  the Fullscreen API (and Safari's prefixed one), and where that is missing or
  refused (iPhone Safari, an iframe without `allow="fullscreen"`, an agent
  asking without a user gesture) an `"expanded"` mode: a fixed, full-viewport
  box. Esc and the button both exit; the root's resize reaches every renderer
  (a `resize` event is sent too); the canvas keeps keyboard focus across the
  switch; a transparent root takes the page's background while full screen,
  so the browser's black backdrop (or the page) never shows through. Controlled
  with `fullscreen` / `onFullscreenChange(on, { source })`,
  `setFullscreen` as the handle method, `data-fancy-3d-fullscreen` on the root
  and `data-fancy-3d-fullscreen-button` on `<FullscreenButton>`. Also
  `FullscreenContext`, `useFullscreenContext`, `nativeFullscreenSupported`.
  `enabled: false` makes the hook inert, for a viewer nested in another that
  owns full screen. It depends on React alone. fancy-3d-three, fancy-3d-babylon and fancy-graph use
  it. See `docs/fullscreen.md`.
- **The DOM `<Canvas>` goes full screen**: `fullscreen`, `defaultFullscreen`,
  `onFullscreenChange` and `fullscreenLabels` props, and `<Canvas.Controls>`
  has a full-screen toggle (`showFullscreen`, default true). The minimap and the
  controls stay inside.

### Changed

- **`<Canvas.Controls>`'s Fit all button wears a `Scan` icon, not `Maximize`.**
  `Maximize` is the full-screen icon, so the toolbar read as having a
  full-screen button it did not have. **Nothing to do**, unless a test looked
  for `.lucide-maximize`: select it by `aria-label="Fit all"` instead.
- The build splits shared code into chunks (`splitting: true`), so the root,
  `./canvas` and `./fullscreen` entries share one `FullscreenContext` under
  both ESM and CJS. **Nothing to do.**
- **`lucide-react` is now a declared dependency (`^0.511.0`, the range
  react-fancy uses) and is no longer bundled.** `<Canvas.Controls>` imported
  its icons without declaring the package, so the build inlined them by
  accident. The dist now imports `lucide-react`, and your package manager
  shares one copy with react-fancy. **Nothing to do.**

## [0.6.0] - 2026-11-28

### Added

- **Theme, unit scale and camera framing are now defined once, in the core,
  for every renderer.** The same Scene rendered very differently on the DOM
  renderer and the WebGL adapters, because each adapter invented its own
  colours (always dark), its own unit scale, its own default node size, and
  left the camera to the app. The core now owns all of it, and
  `fancy-3d-babylon` / `fancy-3d-three` use it:
  - `SCENE_PALETTES`, `resolveSceneTheme(theme?, el?)`, `scenePalette()`: light
    and dark palettes taken from react-fancy's own card surfaces, and the mode
    read the way react-fancy's `dark` variant reads it (`.dark` or
    `[data-theme="dark"]` on an ancestor).
  - `paintWidget(ctx, spec, w, h, opts?)`: the Canvas-2D card painter, moved
    out of the adapters (which each carried an identical copy). It draws in the
    scene palette at the DOM card's metrics (16px padding, 12px labels, a 24px
    KPI value) and scales with the texture, so a card reads the same at any
    resolution.
  - `PX_PER_UNIT` (100 scene px per world unit), `DEFAULT_NODE_SIZE`,
    `nodeSize`, `sceneBounds`, `sceneToWorld(scene)`: one conversion from the
    Scene's CSS-pixel layout to a centred, y-up world.
  - `fitZoom`, `FIT_PADDING`, `FIT_MAX_ZOOM`, `frameScene(scene, { width,
    height, fovY })`: the DOM `<Canvas fitOnMount>` fit, and the front-on camera
    distance that shows a scene at that same scale in 3D.

  Additive: nothing existing changed shape. Nothing to do; to render a Scene
  in WebGL the way the DOM renderer shows it, use the adapters' new
  `<SceneView>`.

### Changed

- `<Canvas fitOnMount>` now computes its zoom with the exported `fitZoom` (the
  same padding and 1.5 cap as before), so the WebGL adapters frame with the
  identical numbers. No visible change; nothing to do.

- **CI: the lab-certificate gate verifies against the lab's rotated key list.**
  The lab's first signing key is retired: certificates it already issued still
  verify, and nothing new it signs ever can. Consumers do nothing.

- **Releases need a lab-run certificate.** `publish.yml` gains a read-only
  `lab-certificate` job that every publishing job needs: a tag is published only
  when the fancy-labs lab has certified that exact version and commit. Consumers
  do nothing; this changes how releases are cut, not what the package does.
- Rebranded the display name to Fancy Dev Kit (README and package description). Package names, the npm scope, URLs and the `fancy-ui` MCP id are unchanged.
- **Docs:** `AGENTS.md` added: the guide to using this package (install, its entries on the Fancy MCP catalog server, API essentials, traps), and it ships in the package. `CONTRIBUTING.md` added for the contributor notes, with `CLAUDE.md` as a symlink to it. The README points to the MCP server and to `AGENTS.md`. No code changed; nothing to do.
- CI: re-pin org third-party allowlist to 2614224

### Fixed

- **Docs:** the README no longer advertises a `<Card3D>` React component or an `@particle-academy/fancy-3d/react` entry point, neither of which exists. The adapters' `/react` entries export `<Stage>`, `<Monitor>` and `useStage`; extruded cards are the `createCard3D` mesh primitive from the adapter's root entry. The Inertia example now imports from `@particle-academy/fancy-3d-babylon/react`. Docs only; nothing to do.
- **`CHANGELOG.md` is now in the published tarball.** `files` did not whitelist it, so npm never shipped it — and this package puts breaking changes in MINOR releases and tells you in the README to read the entry before taking one. The instruction existed for the author, who has the file, and not for the consumer, who is the only one being instructed. Nothing for you to do; the file simply arrives from this release on.

### Security

- Update Vitest to 4.1.12 and patch the transitive undici development dependency for security fixes; dev toolchain only, nothing to do.

- `source-map-js` is pinned forward to `^1.2.2` via `overrides`. Versions up to
  1.2.1 allow an event-loop denial of service through indexed source-map section
  offsets, and it arrives here transitively through the build toolchain.
  **Nothing for a consumer to do, and no runtime change**: an npm package does
  not ship a lockfile, so this governs builds OF this repo, not anything
  installed FROM it. Recorded rather than left silent because the override it
  sits beside — `shell-quote` `^1.9.0`, added for an earlier advisory — was
  carried with no note of why, and had drifted back inside the vulnerable range
  before anyone looked.
- **Dev toolchain only — no runtime change, nothing for consumers to do.** The
  lockfile now resolves `vite` 8.3.5 (was 8.2.2), whose bundled
  `launch-editor` fixes GHSA-587h-7wmj-h5pm (HIGH, `fs.existsSync()` check
  bypassable on Windows), GHSA-698v-4r3x-3vcv (`escapeCmdArgs()` omits `%`
  escaping on Windows) and GHSA-r825-w8mm-5pxw (editor CLI flag
  misinterpretation). `vite` is only reached through the test/dev toolchain
  and the published package does not ship our lockfile, so the exposure was
  this repo's own dev server.

## 0.5.0 — 2026-08-07

### Changed

- **BREAKING — Node 22 is no longer supported.** `engines.node` moves from `>=22` to `>=22`.

  **What you must do:** on Node 22 or newer, nothing. Note npm only *warns* on an `engines` mismatch while **pnpm fails the install**, so this surfaces differently depending on your package manager. Node 18 is end-of-life and 20 is maintenance-only.

- **BREAKING — React 18 is no longer supported.** `peerDependencies.react` / `react-dom` are now `^19.0.0`.

  **What you must do:** on React 19, nothing. On React 18, stay on the previous release, or upgrade your app to 19 first.

  React 18 support was a claim nothing tested — every build and test in this package ran against 19, so the 18 half of the old range was never executed. An untested compatibility claim is worse than an absent one, because it reads as support.

### Why

These are the kit 0.5 platform floors, applied across every package at once so a consumer never has to resolve a mix. **No API changed, nothing was removed, nothing was renamed** — only what the package requires.

## 0.4.2 — 2026-06-03

- Maintenance only (1 internal commit).

## 0.4.1 — 2026-06-02

- Maintenance only (1 internal commit).

## 0.4.0 — 2026-05-27

### Changed

- **BREAKING** — split Babylon adapter out into @particle-academy/fancy-3d-babylon

## 0.3.3 — 2026-05-26

### Added

- **babylon:** re-export layouts (placeOnArc/Grid/Path/Sphere/Wall)

## 0.3.2 — 2026-05-26

### Fixed

- declare ambient `require` in canvas/engines/babylon

## 0.3.1 — 2026-05-04

- Maintenance only (1 internal commit).

## 0.3.0 — 2026-05-02

### Changed

- **BREAKING** — rename <Screen> to <Monitor> (frees the name for fancy-screens)

## 0.2.0 — 2026-05-02

### Added

- Canvas moved from react-fancy; engine-pluggable for Mixed Reality UX

## 0.1.6 — 2026-04-30

### Fixed

- **monitor:** switch screen face to thin createCard3D for correct UV

## 0.1.5 — 2026-04-30

### Fixed

- **monitor,screen:** mount surface on +Z (front) face, DOUBLESIDE plane

## 0.1.4 — 2026-04-30

### Fixed

- **react:** Screen overlays z-sort by 3D depth

## 0.1.3 — 2026-04-30

### Fixed

- **react:** Screen visibility — switch facing cull to abs(dot)

## 0.1.2 — 2026-04-30

- Maintenance only (1 internal commit).

## 0.1.1 — 2026-04-30

- Maintenance only (3 internal commits).

## 0.1.0 — 2026-04-30

### Changed

- initial commit — @particle-academy/fancy-3d v0.1.0
