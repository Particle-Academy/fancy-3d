// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_NODE_SIZE,
  FIT_MAX_ZOOM,
  FIT_PADDING,
  PX_PER_UNIT,
  SCENE_PALETTES,
  fitZoom,
  frameScene,
  paintWidget,
  resolveSceneTheme,
  sceneBounds,
  sceneToWorld,
  type Scene,
  type WidgetSpec,
} from "../src/index";

/**
 * The same Scene must render as the same picture on every engine. These pin the
 * three things that drifted apart between the DOM renderer and the WebGL
 * adapters: the theme a painted card uses, the unit scale and layout, and the
 * camera framing.
 */

const SCENE: Scene = {
  nodes: [
    { id: "revenue", position: { x: 0, y: 40 }, size: { w: 240, h: 150 }, widget: { kind: "kpi", label: "Revenue", value: "$48.2k", delta: "+12.4%", trend: "up" } },
    { id: "signups", position: { x: 300, y: 0 }, size: { w: 300, h: 220 }, widget: { kind: "chart", title: "Signups", variant: "area", series: [3, 7, 5, 9] } },
    { id: "owner", position: { x: 660, y: 40 }, widget: { kind: "profile", name: "Ava Wu", role: "Admin", initials: "AW", status: "online" } },
  ],
  edges: [],
};

/** A 2D context that records what was drawn, in the order it was drawn. */
function recorder() {
  const ops: { op: string; fillStyle?: string; font?: string; text?: string }[] = [];
  const state = { fillStyle: "#000000", strokeStyle: "#000000", font: "10px sans-serif" };
  const stack: (typeof state)[] = [];
  const ctx = {
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v: string) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v: string) { state.strokeStyle = v; },
    get font() { return state.font; },
    set font(v: string) { state.font = v; },
    lineWidth: 1, textAlign: "left", textBaseline: "alphabetic", lineJoin: "miter", globalAlpha: 1,
    scales: [] as [number, number][],
    save() { stack.push({ ...state }); },
    restore() { Object.assign(state, stack.pop()); },
    scale(x: number, y: number) { ctx.scales.push([x, y]); },
    translate() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arcTo() {}, arc() {}, clip() {}, stroke() {},
    fill() { ops.push({ op: "fill", fillStyle: state.fillStyle }); },
    fillRect() { ops.push({ op: "fillRect", fillStyle: state.fillStyle }); },
    fillText(text: string) { ops.push({ op: "text", text, font: state.font, fillStyle: state.fillStyle }); },
    measureText(text: string) { return { width: text.length * 7 }; },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D & { scales: [number, number][] }, ops };
}

afterEach(() => {
  document.documentElement.className = "";
  document.documentElement.removeAttribute("data-theme");
});

describe("theme", () => {
  it("reads the mode the way react-fancy's dark variant does", () => {
    expect(resolveSceneTheme()).toBe("light");
    document.documentElement.classList.add("dark");
    expect(resolveSceneTheme()).toBe("dark");
    document.documentElement.className = "";
    document.documentElement.setAttribute("data-theme", "dark");
    expect(resolveSceneTheme()).toBe("dark");
    expect(resolveSceneTheme("light")).toBe("light");
  });

  it("follows a dark ancestor of the element it is given", () => {
    const wrap = document.createElement("div");
    wrap.className = "dark";
    const el = document.createElement("div");
    wrap.appendChild(el);
    expect(resolveSceneTheme(undefined, el)).toBe("dark");
    expect(resolveSceneTheme("auto", document.createElement("div"))).toBe("light");
  });

  it("matches react-fancy's card surfaces: white in light, zinc-900 in dark", () => {
    expect(SCENE_PALETTES.light.card).toBe("#ffffff");
    expect(SCENE_PALETTES.dark.card).toBe("#18181b");
  });
});

describe("paintWidget", () => {
  const kpi = SCENE.nodes[0].widget as WidgetSpec;

  it("paints a LIGHT card on a light page, as the DOM renderer does", () => {
    const { ctx, ops } = recorder();
    paintWidget(ctx, kpi, 240, 150);
    expect(ops[0]).toEqual({ op: "fill", fillStyle: SCENE_PALETTES.light.card });
    const value = ops.find((o) => o.text === "$48.2k");
    expect(value?.fillStyle).toBe(SCENE_PALETTES.light.text);
  });

  it("paints a dark card under a dark page, and honours an explicit theme", () => {
    document.documentElement.classList.add("dark");
    const a = recorder();
    paintWidget(a.ctx, kpi, 240, 150);
    expect(a.ops[0].fillStyle).toBe(SCENE_PALETTES.dark.card);
    const b = recorder();
    paintWidget(b.ctx, kpi, 240, 150, { theme: "light" });
    expect(b.ops[0].fillStyle).toBe(SCENE_PALETTES.light.card);
  });

  it("uses the DOM card's metrics in scene px: a 24px KPI value, a 12px label", () => {
    const { ctx, ops } = recorder();
    paintWidget(ctx, kpi, 240, 150);
    expect(ops.find((o) => o.text === "$48.2k")?.font).toMatch(/^700 24px /);
    expect(ops.find((o) => o.text === "REVENUE")?.font).toMatch(/^500 12px /);
    expect(ctx.scales[0]).toEqual([1, 1]);
  });

  it("scales the whole card with the texture, so a 2x texture is sharper, not re-laid-out", () => {
    const { ctx, ops } = recorder();
    paintWidget(ctx, kpi, 480, 300, { scenePx: { w: 240, h: 150 } });
    expect(ctx.scales[0]).toEqual([2, 2]);
    expect(ops.find((o) => o.text === "$48.2k")?.font).toMatch(/^700 24px /);
  });
});

describe("unit scale and layout", () => {
  it("places nodes centred on the origin, y up, PX_PER_UNIT px per unit", () => {
    const world = sceneToWorld(SCENE);
    const b = sceneBounds(SCENE)!;
    expect(b).toEqual({ minX: 0, minY: 0, maxX: 900, maxY: 220 });
    const revenue = world.find((p) => p.id === "revenue")!;
    expect(revenue.x).toBeCloseTo((120 - 450) / PX_PER_UNIT);
    expect(revenue.y).toBeCloseTo((110 - 115) / PX_PER_UNIT);
    expect(revenue.width).toBeCloseTo(240 / PX_PER_UNIT);
    expect(revenue.pixelWidth).toBe(240);
    // A node with no size takes the default, everywhere.
    const owner = world.find((p) => p.id === "owner")!;
    expect(owner.pixelWidth).toBe(DEFAULT_NODE_SIZE.w);
    expect(owner.pixelHeight).toBe(DEFAULT_NODE_SIZE.h);
  });

  it("keeps the gaps between nodes: no overlap in world space where there is none in the scene", () => {
    const world = sceneToWorld(SCENE);
    const sorted = [...world].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].x - sorted[i].width / 2 - (sorted[i - 1].x + sorted[i - 1].width / 2);
      expect(gap).toBeCloseTo(60 / PX_PER_UNIT);
    }
  });
});

describe("camera framing", () => {
  it("fits like the DOM Canvas: padding and a zoom cap", () => {
    const b = sceneBounds(SCENE)!;
    expect(fitZoom(b, 1214, 440)).toBeCloseTo(Math.min(1214 / (900 + FIT_PADDING * 2), 440 / (220 + FIT_PADDING * 2)));
    expect(fitZoom(b, 10000, 10000)).toBe(FIT_MAX_ZOOM);
  });

  it("puts the camera level and at the distance where the scene shows at the DOM's scale", () => {
    const fovY = 0.8;
    const f = frameScene(SCENE, { width: 1214, height: 440, fovY });
    expect(f.beta).toBe(Math.PI / 2);
    expect(f.target).toEqual([0, 0, 0]);
    const pxPerWorldUnit = 440 / (2 * f.distance * Math.tan(fovY / 2));
    expect(pxPerWorldUnit / PX_PER_UNIT).toBeCloseTo(f.zoom);
    expect(f.zoom).toBeCloseTo(fitZoom(sceneBounds(SCENE)!, 1214, 440));
  });
});
