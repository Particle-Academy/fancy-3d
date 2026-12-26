// @vitest-environment jsdom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { Button } from "@particle-academy/react-fancy";
import { paintWidget, type WidgetSpec } from "../src/index";
import { Canvas } from "../src/canvas";
import { domAdapter } from "../src/dom";
import { SCREEN_TOKENS } from "../src/theme";
import { tokenFallback } from "../src/token-color";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  // jsdom has no ResizeObserver; the Canvas observes its nodes.
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

/**
 * Classes are resolved the way Tailwind and the browser do: `/NN` is the alpha, and
 * `var(--token, fallback)` is the token when a host sets it, else the fallback.
 */
type Tokens = Record<string, string>;

function resolveVar(value: string, tokens: Tokens): string {
  const match = /^var\((--fancy-[a-z0-9-]+),(.*)\)$/.exec(value);
  if (!match) return value;
  return tokens[match[1] as string] ?? resolveVar(match[2] as string, tokens);
}

/** `dark:bg-[color:var(--fancy-p-x-500,var(--color-rose-500))]/10` to `dark:bg-rose-500/10`. */
function paint(cls: string, tokens: Tokens = {}): string {
  const match = /^(.*)-\[color:(.*)\](\/\d+)?$/.exec(cls);
  if (!match) return cls;
  const colour = resolveVar(match[2] as string, tokens).replace(/^var\(--color-([a-z]+-\d+)\)$/, "$1");
  return `${match[1]}-${colour}${match[3] ?? ""}`;
}

/** Every class of `el`, painted and sorted, so two elements can be compared whole. */
const classes = (el: Element, tokens?: Tokens) => [...el.classList].map((c) => paint(c, tokens)).sort();
/** The classes that still name a fixed palette colour once every token is set. */
const FIXED = /-(?:zinc|green|violet|indigo|blue)-\d+/;
/** Every token `el` reads, each set to a colour of its own. */
const allTokens = (el: Element): Tokens =>
  Object.fromEntries([...el.className.matchAll(/--fancy-[a-z0-9-]+/g)].map(([t], i) => [t, `#0000${String(i).padStart(2, "0")}`]));

const page = document.documentElement;
const roots: Root[] = [];
afterEach(() => {
  act(() => roots.splice(0).forEach((r) => r.unmount()));
  document.body.innerHTML = "";
  page.removeAttribute("style");
  page.removeAttribute("class");
});
function mount(el: ReactElement): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(el));
  return host;
}
const dom = (spec: WidgetSpec, selected = false) => mount(<>{domAdapter.render(spec, { nodeId: "n", selected } as never)}</>);
const css = (value: string | null, tokens: Tokens = {}) => resolveVar(value!.replace(/,\s+/g, ","), tokens);

/** Every fill and stroke colour paintWidget uses for `spec`, in order. */
function painted(spec: WidgetSpec, opts: Parameters<typeof paintWidget>[4] = {}): string[] {
  const used: string[] = [];
  const state: Record<string, unknown> = { measureText: (t: string) => ({ width: t.length * 7 }) };
  const ctx = new Proxy(state, {
    get: (s, k: string) => {
      if (k === "fill" || k === "fillText" || k === "fillRect") return () => { used.push(s.fillStyle as string); };
      if (k === "stroke") return () => { used.push(s.strokeStyle as string); };
      return k in s ? s[k] : () => {};
    },
    set: (s, k: string, v) => { s[k] = v; return true; },
  });
  paintWidget(ctx as unknown as CanvasRenderingContext2D, spec, 240, 150, opts);
  return used;
}

const screen = (over: object = {}): WidgetSpec => ({ kind: "screen", content: { type: "label", title: "T", subtitle: "S" }, ...over });
const image = screen({ content: { type: "image", src: "/x.png" }, on: false });
const THEME: Tokens = {
  "--fancy-p-neutral-950": "#000001", "--fancy-surface-dark": "#000002", "--fancy-text-dark": "#000003", "--fancy-text-muted-dark": "#000004",
  "--fancy-text-faint-dark": "#000005", "--fancy-p-success-500": "#000006", "--fancy-p-neutral-600": "#000007",
};
const setTheme = (tokens: Tokens) => Object.entries(tokens).forEach(([k, v]) => page.style.setProperty(k, v));

describe("a screen widget", () => {
  /** bezel, panel, light; and the two text colours, which are classes. */
  const parts = (spec: WidgetSpec, tokens?: Tokens) => {
    const host = dom(spec);
    const styled = [...host.querySelectorAll<HTMLElement>("[style]")].map((e) => css(/background: ([^;]+)/.exec(e.getAttribute("style")!)![1]!, tokens));
    const text = [...host.querySelectorAll(".text-center > div")].map((e) => classes(e, tokens).find((c) => /^text-(?:zinc|#)/.test(c)));
    return { styled, text };
  };
  const rgb = (n: number) => [`#00000${n}`, `rgb(0, 0, ${n})`];

  it("DOM: with no token set, every part is the colour it always was", () => {
    expect(parts(screen()).text).toEqual(["text-zinc-100", "text-zinc-400"]);
    expect(Object.fromEntries(Object.entries(SCREEN_TOKENS).map(([k, v]) => [k, tokenFallback(v)]))).toEqual({
      bezel: "#0b0f17", background: "#020617", title: "#f4f4f5", subtitle: "#a1a1aa", imageLabel: "#71717a", lightOn: "#10b981", lightOff: "#475569",
    });
    expect(parts(screen()).styled).toEqual(["#0b0f17", "#020617", "#10b981"]);
    expect(parts(image).styled).toEqual(["#0b0f17", "#020617", "#475569"]);
  });

  it("DOM: every part follows its token", () => {
    const on = parts(screen(), THEME);
    [1, 2, 6].forEach((n, i) => expect(rgb(n)).toContain(on.styled[i]));
    expect(on.text).toEqual(["text-#000003", "text-#000004"]);
    expect(rgb(7)).toContain(parts(image, THEME).styled[2]);
  });

  it("painted: with no token set, every part is the colour it always was, in either theme", () => {
    for (const theme of ["light", "dark"] as const) {
      expect(painted(screen(), { theme })).toEqual(["#0b0f17", "#020617", "#f4f4f5", "#a1a1aa", "#10b981"]);
      expect(painted(image, { theme })).toEqual(["#0b0f17", "#020617", "#71717a", "#475569"]);
    }
  });

  it("painted: every part follows its token, and a colour in the spec still wins", () => {
    setTheme(THEME);
    expect(painted(screen())).toEqual(["#000001", "#000002", "#000003", "#000004", "#000006"]);
    expect(painted(image)).toEqual(["#000001", "#000002", "#000005", "#000007"]);
    expect(painted(screen({ bezel: "#abcdef", background: "#fedcba" })).slice(0, 2)).toEqual(["#abcdef", "#fedcba"]);
  });
});

describe("the scene accent", () => {
  const chart: WidgetSpec = { kind: "chart", title: "C", variant: "area", series: [1, 3, 2] };
  const action: WidgetSpec = { kind: "action", title: "A", buttons: [{ label: "Go", variant: "primary" }] };
  const line = (tokens?: Tokens) => [...dom(chart).querySelectorAll("path")].map((p) => css(p.getAttribute("stroke") ?? p.getAttribute("fill"), tokens));

  it("with no token set, the chart line, the ring and the primary button are the indigo they always were", () => {
    expect(line()).toEqual(["#6366f1", "#6366f1"]);
    expect(painted(chart, { theme: "light" })).toContain("rgba(99, 102, 241, 0.18)");
    expect(painted(chart, { theme: "dark" })).toContain("#818cf8");
    expect(classes(dom(chart, true).firstElementChild!)).toContain("ring-indigo-500");
    expect(classes(dom(action).querySelector("button")!)).toEqual(classes(mount(<Button size="sm" color="indigo">Go</Button>).querySelector("button")!));
  });

  it("follows the accent scale, painted and in the DOM", () => {
    const tokens = { "--fancy-p-accent-400": "#000040", "--fancy-p-accent-500": "#000050", "--fancy-p-accent-600": "#000060" };
    setTheme(tokens);
    expect(line(tokens)).toEqual(["#000050", "#000050"]);
    expect(painted(chart, { theme: "light" })).toContain("rgba(0, 0, 80, 0.18)");
    expect(painted(chart, { theme: "dark" })).toContain("#000040");
    expect(classes(dom(chart, true).firstElementChild!, tokens)).toContain("ring-#000050");
    expect(classes(dom(action).querySelector("button")!, tokens).filter((c) => FIXED.test(c))).toEqual([]);
  });

  it("a short or translucent hex in the token still gives a translucent chart fill", () => {
    for (const value of ["#0af", "#00aaffcc"]) {
      setTheme({ "--fancy-p-accent-500": value });
      expect(painted(chart, { theme: "light" })).toContain("rgba(0, 170, 255, 0.18)");
    }
  });
});

describe("canvas edge markers", () => {
  const marks = (tokens?: Tokens) =>
    [...mount(<Canvas>{null}</Canvas>).querySelectorAll("marker *")].map((e) => {
      const stroke = e.getAttribute("stroke");
      return css(stroke ?? e.getAttribute("fill"), tokens);
    });

  it("are the grey they always were, and follow the neutral scale", () => {
    expect(marks()).toEqual(Array(8).fill("#71717a"));
    expect(marks({ "--fancy-p-neutral-500": "#000009" })).toEqual(Array(8).fill("#000009"));
  });
});
