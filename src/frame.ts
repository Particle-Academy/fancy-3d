/**
 * Unit scale, layout and camera framing — defined ONCE, here, for every renderer.
 *
 * A `Scene` is laid out in CSS pixels: `position` is a node's top-left corner
 * and `size` its box, with y growing downward, exactly as the DOM renderer
 * places it. A WebGL renderer needs world units, a y-up axis and a camera. If
 * each adapter (or each app) picks those for itself, the same Scene comes out
 * at a different size, spacing and angle on every engine. These functions are
 * the one conversion, and the camera they produce shows the scene at the same
 * on-screen scale the DOM `<Canvas fitOnMount>` would.
 *
 * World convention (right-handed, as three.js): x to the viewer's right, y up,
 * z toward the viewer; the scene is centred on the origin and faces +z. An
 * adapter for a left-handed engine (Babylon.js) converts at its own boundary.
 */
import type { Scene, SceneNode } from "./scene";

/** CSS pixels of a Scene per world unit. The one unit scale for every engine. */
export const PX_PER_UNIT = 100;

/** The box a node takes when its `size` is not given. */
export const DEFAULT_NODE_SIZE: Readonly<{ w: number; h: number }> = { w: 240, h: 150 };

/** Space kept around the scene when it is fitted into a viewport, in scene px. */
export const FIT_PADDING = 40;

/** A fitted scene is never magnified past this. */
export const FIT_MAX_ZOOM = 1.5;

export interface SceneBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** A node's box, in scene px. */
export function nodeSize(node: SceneNode): { w: number; h: number } {
  return node.size ?? DEFAULT_NODE_SIZE;
}

/** The box around every node, in scene px; `null` for an empty scene. */
export function sceneBounds(scene: Scene): SceneBounds | null {
  if (scene.nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of scene.nodes) {
    const { w, h } = nodeSize(node);
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + w);
    maxY = Math.max(maxY, node.position.y + h);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * The zoom that fits `bounds` into a `width` x `height` viewport: what the DOM
 * `<Canvas fitOnMount>` applies, and what `frameScene` reproduces in 3D.
 */
export function fitZoom(bounds: SceneBounds, width: number, height: number): number {
  const contentW = bounds.maxX - bounds.minX + FIT_PADDING * 2;
  const contentH = bounds.maxY - bounds.minY + FIT_PADDING * 2;
  if (width <= 0 || height <= 0 || contentW <= 0 || contentH <= 0) return 1;
  return Math.min(width / contentW, height / contentH, FIT_MAX_ZOOM);
}

/** Where one node sits in the world, in world units (see the module note for axes). */
export interface WorldPlacement {
  id: string;
  /** Centre of the node. */
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  /** The node's box in scene px — the size to paint or mount its widget at. */
  pixelWidth: number;
  pixelHeight: number;
}

/**
 * Every node's world placement: centred on the origin, y flipped to point up,
 * `PX_PER_UNIT` scene px per unit. `position.z` (scene px) moves a node toward
 * the viewer.
 */
export function sceneToWorld(scene: Scene, pxPerUnit: number = PX_PER_UNIT): WorldPlacement[] {
  const bounds = sceneBounds(scene);
  if (!bounds) return [];
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midY = (bounds.minY + bounds.maxY) / 2;
  return scene.nodes.map((node) => {
    const { w, h } = nodeSize(node);
    return {
      id: node.id,
      x: (node.position.x + w / 2 - midX) / pxPerUnit,
      y: (midY - (node.position.y + h / 2)) / pxPerUnit,
      z: (node.position.z ?? 0) / pxPerUnit,
      width: w / pxPerUnit,
      height: h / pxPerUnit,
      pixelWidth: w,
      pixelHeight: h,
    };
  });
}

export interface SceneFrameOptions {
  /** Viewport size in CSS px. */
  width: number;
  height: number;
  /** The camera's VERTICAL field of view, in radians. */
  fovY: number;
  /** Scene px per world unit. Defaults to `PX_PER_UNIT`. */
  pxPerUnit?: number;
}

/** A front-on camera for a scene, in the world convention above. */
export interface SceneFrame {
  /** The point the camera looks at: the scene's centre, the origin. */
  target: [number, number, number];
  /** Distance from the target along +z. */
  distance: number;
  /** Polar angle from +y: always pi/2, level with the scene, never tilted. */
  beta: number;
  /** The fitted zoom: screen px per scene px at the target plane. */
  zoom: number;
}

/**
 * The camera that shows `scene` exactly as the DOM `<Canvas fitOnMount>` shows
 * it: level and front-on, at the distance where one scene px covers `zoom`
 * screen px on the plane the cards sit in.
 */
export function frameScene(scene: Scene, opts: SceneFrameOptions): SceneFrame {
  const pxPerUnit = opts.pxPerUnit ?? PX_PER_UNIT;
  const bounds = sceneBounds(scene);
  const zoom = bounds ? fitZoom(bounds, opts.width, opts.height) : 1;
  const height = opts.height > 0 ? opts.height : 1;
  // Screen px per world unit at distance d: height / (2 d tan(fov/2)).
  // Set that equal to zoom * pxPerUnit and solve for d.
  const distance = height / (2 * Math.tan(opts.fovY / 2) * zoom * pxPerUnit);
  return { target: [0, 0, 0], distance, beta: Math.PI / 2, zoom };
}
