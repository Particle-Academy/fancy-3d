/**
 * @particle-academy/fancy-3d
 *
 * Engine-agnostic 3D core for Particle Academy's fancy components. Owns the
 * `Scene` types, the `<Canvas>` surface, and the DOM (CSS-3D) renderer. WebGL
 * adapters ship as sibling packages so engine costs are only paid by consumers
 * that actually need WebGL:
 *
 *   - `@particle-academy/fancy-3d-babylon` — BabylonJS adapter (Stage, Monitor,
 *     primitives incl. createCard3D, layouts; WebGL renderer)
 *   - sibling packages can ship three.js, WebGPU, WebXR, etc.
 *
 * Typical import shape:
 *
 *   import { Scene, ScreenSpec, Canvas } from "@particle-academy/fancy-3d";
 *   import { domAdapter }                from "@particle-academy/fancy-3d/dom";
 *   import { Stage, Monitor }            from "@particle-academy/fancy-3d-babylon/react";
 *   import { babylonEngine }             from "@particle-academy/fancy-3d-babylon/engine";
 *
 * `@particle-academy/react-fancy` is an optional peer dependency — only the
 * DOM adapter needs it.
 */
export type {
  Scene,
  SceneNode,
  SceneEdge,
  WidgetAdapter,
  WidgetSpec,
  AdapterContext,
  KpiSpec,
  ChartSpec,
  KanbanSpec,
  TableSpec,
  ProfileSpec,
  CalloutSpec,
  FormSpec,
  ActionSpec,
  TimelineSpec,
  CodeSpec,
  ImageSpec,
  TextSpec,
  DemoPageSpec,
  ScreenSpec,
} from "./scene";

export { nextId, renderScene } from "./scene";

/**
 * `<Canvas>` — engine-pluggable 2D pan/zoom surface. Default `engine="dom"`
 * (no extra runtime). For WebGL pass an engine object from a companion
 * adapter — e.g.
 *
 *   import { Canvas } from "@particle-academy/fancy-3d";
 *   import { babylonEngine } from "@particle-academy/fancy-3d-babylon/engine";
 *   <Canvas engine={babylonEngine} />
 *
 * or implement `CanvasEngine` yourself for three.js / native canvas / WebXR.
 * The 2D node graph and the active 3D scene live alongside each other; this
 * is the foundation for hybrid 2D-in-3D and Mixed Reality scenes.
 *
 *   import { Canvas, useCanvas } from "@particle-academy/fancy-3d/canvas";
 *
 * Re-exported here for discoverability; the subpath import is tree-shake friendly.
 */
export {
  Canvas,
  useCanvas,
  domEngine,
} from "./canvas";
export type {
  CanvasProps,
  CanvasNodeProps,
  CanvasEdgeProps,
  CanvasMinimapProps,
  CanvasControlsProps,
  CanvasContextValue,
  CanvasEngine,
  CanvasEngineSpec,
  EngineHandle,
  ViewportState,
  EdgeAnchor,
  GridStyle,
} from "./canvas";

/**
 * Theme, unit scale and camera framing — defined once, here, and honoured by
 * every renderer: the DOM `<Canvas>` fits with `fitZoom`, and the WebGL
 * adapters place nodes with `sceneToWorld`, aim with `frameScene` and paint
 * cards with `paintWidget` in the scene palette.
 */
export {
  PX_PER_UNIT,
  DEFAULT_NODE_SIZE,
  FIT_PADDING,
  FIT_MAX_ZOOM,
  nodeSize,
  sceneBounds,
  fitZoom,
  sceneToWorld,
  frameScene,
} from "./frame";
export type { SceneBounds, WorldPlacement, SceneFrame, SceneFrameOptions } from "./frame";
export { SCENE_PALETTES, SCENE_PALETTE_TOKENS, DARK_THEME_SELECTOR, resolveSceneTheme, scenePalette } from "./theme";
export { resolveTokenColor, tokenFallback } from "./token-color";
export type { SceneTheme, ScenePalette } from "./theme";
export { paintWidget } from "./paint";
export type { PaintWidgetOptions } from "./paint";

/**
 * Full screen for every viewer: the viewer's root container goes full screen
 * (the Fullscreen API, else a fixed full-viewport box), so its overlays come
 * along. Also at `@particle-academy/fancy-3d/fullscreen`, which depends on
 * React alone; both paths share one `FullscreenContext`.
 */
export {
  DEFAULT_FULLSCREEN_LABELS,
  FullscreenButton,
  FullscreenContext,
  nativeFullscreenSupported,
  useFullscreen,
  useFullscreenContext,
} from "./fullscreen";
export type {
  FullscreenButtonPlacement,
  FullscreenButtonProps,
  FullscreenChangeMeta,
  FullscreenController,
  FullscreenLabels,
  FullscreenMode,
  FullscreenSource,
  UseFullscreenOptions,
} from "./fullscreen";
