# Full screen

`@particle-academy/fancy-3d/fullscreen` (also re-exported from the package root)
is the one full-screen implementation every fancy-3d viewer uses: the DOM
`<Canvas>`, fancy-3d-three's and fancy-3d-babylon's `<Stage>` / `<SceneView>`,
and fancy-graph's `<GraphView>` / `<GraphView3D>`. It depends on React alone.

## What goes full screen

The viewer's **root container**, never the bare canvas. Everything rendered
inside it comes along: the controls overlay, labels, breadcrumbs, fact cards,
Monitors, the minimap. Anything a host renders *outside* the root does not, so
put overlays in the viewer's `overlay` slot (Stage, SceneView, GraphView,
GraphView3D) or inside `<Canvas>`.

## How

| Situation | Mode |
|---|---|
| The browser offers the Fullscreen API (or Safari's prefixed one) | `"native"`: `root.requestFullscreen()` |
| No API (iPhone Safari), or the request is refused (an iframe without `allow="fullscreen"`) | `"expanded"`: the root becomes `position: fixed`, full viewport, `z-index` 50, and the page stops scrolling |
| No user gesture: an agent's or a timer's request, where `navigator.userActivation.isActive` is false | `"expanded"`, without asking the API (which would refuse and warn in the console) |
| `mode: "expanded"` | always expanded |

- **Esc and the button both exit.** In native mode the browser takes Esc; in
  expanded mode the hook does, once, before the canvas sees it (so Esc leaves
  full screen without also clearing the selection, as in native mode). An Esc
  meant for an open popup (inside a react-fancy portal, or on a trigger with
  `aria-expanded="true"`) is left to the popup.
- **Resize.** The root changes size, so a renderer that observes its container
  resizes and resets its camera aspect. A `resize` event is also dispatched for
  renderers that only listen to the window.
- **Focus.** The button does not take focus on a pointer click, so the canvas
  keeps the camera keys; whatever had focus inside the viewer keeps it across the
  switch, and focus moves into the viewer when it was outside.
- **Background.** A root with a transparent background takes the first opaque
  background above it (white if none) while full screen, and gets its own back
  on exit: otherwise native mode shows the browser's black backdrop through it
  and expanded mode shows the page. A root with its own colour keeps it.
- **Popups.** In native mode only the full-screen element is painted. react-fancy
  6.32.0+ portals follow `document.fullscreenElement`, so menus, listboxes and
  tooltips opened from the viewer stay visible. In expanded mode they stay in
  `<body>` and open above the viewer (both at `z-index` 50, popups later in the
  document). `portalContainer` is the root while full screen, for any other
  portal.

## API

```tsx
import { useFullscreen, FullscreenButton, FullscreenContext } from "@particle-academy/fancy-3d/fullscreen";

function Viewer() {
  const root = useRef<HTMLDivElement>(null);
  const fs = useFullscreen(root, { defaultFullscreen: false, onFullscreenChange: (on, { source }) => {} });
  return (
    <FullscreenContext.Provider value={fs}>
      <div ref={root} style={{ position: "relative", height: 480 }}>
        <canvas tabIndex={0} />
        <FullscreenButton placement="bottom-right" />
      </div>
    </FullscreenContext.Provider>
  );
}
```

`useFullscreen(ref, options)`:

| Option | Default | |
|---|---|---|
| `fullscreen` | - | Controlled flag |
| `defaultFullscreen` | `false` | Uncontrolled start |
| `onFullscreenChange` | - | `(on, { source: "user" \| "api" \| "browser" })`. `"browser"` is the user leaving the browser's own full screen; a controlled host should follow it |
| `mode` | `"auto"` | `"auto"` or `"expanded"` |
| `closeOnEscape` | `true` | Esc leaves expanded mode |
| `zIndex` | `50` | Expanded mode's stacking order |
| `labels` | English | `{ enter, exit }`: the button's accessible names |
| `enabled` | `true` | `false`: inert (no attribute, no listeners), for a viewer nested in one that owns full screen |

Returns a `FullscreenController`: `fullscreen`, `mode` (`"native"`,
`"expanded"` or null), `nativeSupported`, `setFullscreen(on, { source? })` (the
handle method, source `"api"` by default), `toggle()`, `portalContainer`,
`labels`.

Stable handles: the root carries `data-fancy-3d-fullscreen="true|false"` and,
while active, `data-fancy-3d-fullscreen-mode="native|expanded"`; the button
carries `data-fancy-3d-fullscreen-button` and `data-fullscreen`.

`<FullscreenButton>` reads the nearest `FullscreenContext` (or a `controller`
prop) and renders nothing outside one. `placement`: a corner (default
`"bottom-right"`) or `"inline"` for a toolbar. Colours are CSS variables:
`--fancy-3d-control-bg`, `--fancy-3d-control-bg-hover`, `--fancy-3d-control-fg`,
`--fancy-3d-control-border`.

## Limits of the expanded mode

`position: fixed` is fixed to the viewport only while no ancestor of the root has
a `transform`, `filter` or `perspective`; with one, the box is fixed to that
ancestor instead. The browser's top layer would escape that, but it would also
cover every popup portalled to `<body>`, so the fallback does not use it.
