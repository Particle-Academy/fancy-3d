// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  FullscreenButton,
  FullscreenContext,
  useFullscreen,
  useFullscreenContext,
  type FullscreenController,
  type UseFullscreenOptions,
} from "../src/fullscreen";
import { Canvas } from "../src/canvas";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no ResizeObserver; the Canvas observes its nodes.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

/* ---------------------------------------------------------------- */
/* A mocked Fullscreen API: requestFullscreen resolves (or rejects)  */
/* and fires fullscreenchange, as a browser does.                     */
/* ---------------------------------------------------------------- */

let fsElement: Element | null = null;
let rejectNext = false;
const proto = HTMLElement.prototype as HTMLElement & { requestFullscreen?: () => Promise<void> };
const original = proto.requestFullscreen;

function installApi() {
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fsElement });
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => true });
  proto.requestFullscreen = function (this: HTMLElement) {
    if (rejectNext) {
      rejectNext = false;
      return Promise.reject(new TypeError("Permissions check failed"));
    }
    fsElement = this;
    document.dispatchEvent(new Event("fullscreenchange"));
    return Promise.resolve();
  };
  (document as { exitFullscreen?: () => Promise<void> }).exitFullscreen = () => {
    fsElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
    return Promise.resolve();
  };
}

function removeApi() {
  delete (proto as { requestFullscreen?: unknown }).requestFullscreen;
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => undefined });
  delete (document as { exitFullscreen?: unknown }).exitFullscreen;
}

/** The browser's own exit: Esc in native full screen, F11, the close pill. */
function browserExit() {
  act(() => {
    fsElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function pressEscape(on: Element = document.activeElement ?? document.body) {
  const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => {
    on.dispatchEvent(e);
  });
  return e;
}

/* ---------------------------------------------------------------- */

let ctl: FullscreenController;

function Viewer({ options, children }: { options?: UseFullscreenOptions; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fs = useFullscreen(ref, options);
  ctl = fs;
  return (
    <FullscreenContext.Provider value={fs}>
      <div ref={ref} data-viewer="" style={{ height: 300 }}>
        <canvas tabIndex={0} data-canvas="" />
        <div data-overlay="">
          <button type="button" data-overlay-button="">overlay</button>
        </div>
        <FullscreenButton />
        {children}
      </div>
    </FullscreenContext.Provider>
  );
}

function mount(el: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return {
    host,
    rerender: (next: ReactElement) => act(() => root.render(next)),
    unmount: () => act(() => root.unmount()),
  };
}

const viewer = () => document.querySelector<HTMLElement>("[data-viewer]")!;
const button = () => document.querySelector<HTMLButtonElement>("[data-fancy-3d-fullscreen-button]")!;

beforeEach(() => {
  fsElement = null;
  rejectNext = false;
  installApi();
});

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.style.overflow = "";
  if (original) proto.requestFullscreen = original;
  else delete (proto as { requestFullscreen?: unknown }).requestFullscreen;
});

describe("useFullscreen: the Fullscreen API", () => {
  it("full-screens the ROOT container, not the canvas, so every overlay comes along", async () => {
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    expect(document.fullscreenElement).toBe(viewer());
    expect(viewer().contains(document.querySelector("[data-overlay]"))).toBe(true);
    expect(viewer().getAttribute("data-fancy-3d-fullscreen")).toBe("true");
    expect(viewer().getAttribute("data-fancy-3d-fullscreen-mode")).toBe("native");
    expect(ctl.mode).toBe("native");
    view.unmount();
  });

  it("the button carries a stable handle and reflects the state", async () => {
    const view = mount(<Viewer />);
    expect(button().getAttribute("data-fullscreen")).toBe("false");
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().getAttribute("aria-label")).toBe("Enter full screen");
    act(() => button().click());
    await flush();
    expect(button().getAttribute("data-fullscreen")).toBe("true");
    expect(button().getAttribute("aria-label")).toBe("Exit full screen");
    view.unmount();
  });

  it("the button exits", async () => {
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    act(() => button().click());
    await flush();
    expect(document.fullscreenElement).toBe(null);
    expect(viewer().getAttribute("data-fancy-3d-fullscreen")).toBe("false");
    expect(viewer().hasAttribute("data-fancy-3d-fullscreen-mode")).toBe(false);
    view.unmount();
  });

  it("leaving through the browser (Esc in native full screen) is reported, source browser", async () => {
    const onChange = vi.fn();
    const view = mount(<Viewer options={{ onFullscreenChange: onChange }} />);
    act(() => button().click());
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(true, { source: "user" });
    browserExit();
    expect(onChange).toHaveBeenLastCalledWith(false, { source: "browser" });
    expect(ctl.fullscreen).toBe(false);
    expect(viewer().getAttribute("data-fancy-3d-fullscreen")).toBe("false");
    view.unmount();
  });

  it("is controlled: fullscreen + onFullscreenChange", async () => {
    const onChange = vi.fn();
    function Host() {
      const [on, setOn] = useState(false);
      return (
        <Viewer
          options={{
            fullscreen: on,
            onFullscreenChange: (next, meta) => {
              onChange(next, meta);
              setOn(next);
            },
          }}
        />
      );
    }
    const view = mount(<Host />);
    act(() => button().click());
    await flush();
    expect(onChange).toHaveBeenCalledWith(true, { source: "user" });
    expect(document.fullscreenElement).toBe(viewer());
    view.unmount();
  });

  it("a controlled host that refuses keeps it out of full screen", async () => {
    const onChange = vi.fn();
    const view = mount(<Viewer options={{ fullscreen: false, onFullscreenChange: onChange }} />);
    act(() => button().click());
    await flush();
    expect(onChange).toHaveBeenCalledWith(true, { source: "user" });
    expect(document.fullscreenElement).toBe(null);
    expect(viewer().getAttribute("data-fancy-3d-fullscreen")).toBe("false");
    view.unmount();
  });

  it("the prop drives it: an agent setting fullscreen=true", async () => {
    const view = mount(<Viewer options={{ fullscreen: false }} />);
    view.rerender(<Viewer options={{ fullscreen: true }} />);
    await flush();
    expect(document.fullscreenElement).toBe(viewer());
    view.rerender(<Viewer options={{ fullscreen: false }} />);
    await flush();
    expect(document.fullscreenElement).toBe(null);
    view.unmount();
  });

  it("setFullscreen is the handle method, source api by default", async () => {
    const onChange = vi.fn();
    const view = mount(<Viewer options={{ onFullscreenChange: onChange }} />);
    act(() => ctl.setFullscreen(true));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(true, { source: "api" });
    expect(ctl.mode).toBe("native");
    act(() => ctl.setFullscreen(false));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith(false, { source: "api" });
    expect(onChange).toHaveBeenCalledTimes(2);
    // No change, no event.
    act(() => ctl.setFullscreen(false));
    expect(onChange).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it("exits full screen on unmount", async () => {
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    view.unmount();
    expect(document.fullscreenElement).toBe(null);
  });

  it("portalContainer is the root while full screen, else null", async () => {
    let seen: HTMLElement | null | undefined;
    function Probe() {
      seen = useFullscreenContext()?.portalContainer;
      return null;
    }
    const view = mount(
      <Viewer>
        <Probe />
      </Viewer>,
    );
    expect(seen).toBe(null);
    act(() => button().click());
    await flush();
    expect(seen).toBe(viewer());
    view.unmount();
  });

  it("keeps keyboard focus on the canvas across the switch (the button does not steal it)", async () => {
    const view = mount(<Viewer />);
    const canvas = document.querySelector<HTMLCanvasElement>("[data-canvas]")!;
    canvas.focus();
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    act(() => {
      button().dispatchEvent(down);
    });
    expect(down.defaultPrevented).toBe(true);
    act(() => button().click());
    await flush();
    expect(document.activeElement).toBe(canvas);
    act(() => button().click());
    await flush();
    expect(document.activeElement).toBe(canvas);
    view.unmount();
  });

  it("moves focus into the viewer when it was outside", async () => {
    const outside = document.createElement("input");
    document.body.append(outside);
    const view = mount(<Viewer />);
    outside.focus();
    act(() => ctl.setFullscreen(true));
    await flush();
    expect(viewer().contains(document.activeElement)).toBe(true);
    view.unmount();
  });
});

describe("useFullscreen: the fallback (no Fullscreen API, e.g. iOS Safari)", () => {
  beforeEach(() => removeApi());

  it("expands the root to a fixed, full-viewport box", async () => {
    const view = mount(<Viewer />);
    expect(ctl.nativeSupported).toBe(false);
    act(() => button().click());
    await flush();
    const s = viewer().style;
    expect(s.position).toBe("fixed");
    expect([s.top, s.right, s.bottom, s.left]).toEqual(["0px", "0px", "0px", "0px"]);
    expect(s.width).toBe("100%");
    expect(s.height).toBe("100%");
    expect(s.zIndex).toBe("50");
    expect(viewer().getAttribute("data-fancy-3d-fullscreen-mode")).toBe("expanded");
    expect(ctl.mode).toBe("expanded");
    expect(document.documentElement.style.overflow).toBe("hidden");
    view.unmount();
  });

  it("restores the root's own style and the page scroll on exit", async () => {
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    act(() => button().click());
    await flush();
    const s = viewer().style;
    expect(s.position).toBe("");
    expect(s.height).toBe("300px");
    expect(s.zIndex).toBe("");
    expect(document.documentElement.style.overflow).toBe("");
    expect(viewer().getAttribute("data-fancy-3d-fullscreen")).toBe("false");
    view.unmount();
  });

  it("Esc exits, and does not also reach the canvas (parity with native)", async () => {
    const onChange = vi.fn();
    const view = mount(<Viewer options={{ onFullscreenChange: onChange }} />);
    const canvas = document.querySelector<HTMLCanvasElement>("[data-canvas]")!;
    const canvasKeys = vi.fn();
    canvas.addEventListener("keydown", canvasKeys);
    canvas.focus();
    act(() => button().click());
    await flush();
    pressEscape(canvas);
    expect(onChange).toHaveBeenLastCalledWith(false, { source: "user" });
    expect(viewer().style.position).toBe("");
    expect(canvasKeys).not.toHaveBeenCalled();
    view.unmount();
  });

  it("Esc inside an open popup closes the popup, not full screen", async () => {
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    const popup = document.createElement("div");
    popup.setAttribute("data-react-fancy-portal", "");
    const option = document.createElement("button");
    popup.append(option);
    document.body.append(popup);
    pressEscape(option);
    expect(ctl.mode).toBe("expanded");
    const trigger = document.querySelector<HTMLButtonElement>("[data-overlay-button]")!;
    trigger.setAttribute("aria-expanded", "true");
    pressEscape(trigger);
    expect(ctl.mode).toBe("expanded");
    view.unmount();
  });

  it("closeOnEscape: false keeps it", async () => {
    const view = mount(<Viewer options={{ closeOnEscape: false }} />);
    act(() => button().click());
    await flush();
    pressEscape(viewer());
    expect(ctl.mode).toBe("expanded");
    view.unmount();
  });

  it("tells window-resize renderers the size changed", async () => {
    const onResize = vi.fn();
    window.addEventListener("resize", onResize);
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(onResize).toHaveBeenCalled();
    window.removeEventListener("resize", onResize);
    view.unmount();
  });

  it("mode: expanded never asks the API, even where it exists", async () => {
    installApi();
    const view = mount(<Viewer options={{ mode: "expanded" }} />);
    act(() => button().click());
    await flush();
    expect(document.fullscreenElement).toBe(null);
    expect(ctl.mode).toBe("expanded");
    view.unmount();
  });

  it("a refused request (no user gesture, iframe policy) falls back to expanded", async () => {
    installApi();
    rejectNext = true;
    const view = mount(<Viewer />);
    act(() => ctl.setFullscreen(true));
    await flush();
    expect(document.fullscreenElement).toBe(null);
    expect(ctl.mode).toBe("expanded");
    expect(viewer().style.position).toBe("fixed");
    view.unmount();
  });
});

describe("useFullscreen: user activation", () => {
  // A request with no user gesture (an agent, a timer) is refused by the browser,
  // and Chrome logs a console warning every time. Where the browser reports
  // activation, such a request goes straight to expanded and never asks.
  let active = false;
  let asked = 0;
  beforeEach(() => {
    active = false;
    asked = 0;
    Object.defineProperty(navigator, "userActivation", { configurable: true, get: () => ({ isActive: active, hasBeenActive: active }) });
    const request = proto.requestFullscreen!;
    proto.requestFullscreen = function (this: HTMLElement) {
      asked++;
      return request.call(this);
    };
  });
  afterEach(() => {
    delete (navigator as { userActivation?: unknown }).userActivation;
  });

  it("an agent's request without a gesture expands without calling the Fullscreen API", async () => {
    const view = mount(<Viewer />);
    act(() => ctl.setFullscreen(true));
    await flush();
    expect(asked).toBe(0);
    expect(document.fullscreenElement).toBe(null);
    expect(ctl.mode).toBe("expanded");
    expect(viewer().getAttribute("data-fancy-3d-fullscreen-mode")).toBe("expanded");
    view.unmount();
  });

  it("a click (an active gesture) still takes native full screen", async () => {
    const view = mount(<Viewer />);
    active = true;
    act(() => button().click());
    await flush();
    expect(asked).toBe(1);
    expect(document.fullscreenElement).toBe(viewer());
    expect(ctl.mode).toBe("native");
    view.unmount();
  });

  it("without navigator.userActivation (older browsers) it asks the API, as before", async () => {
    delete (navigator as { userActivation?: unknown }).userActivation;
    const view = mount(<Viewer />);
    act(() => ctl.setFullscreen(true));
    await flush();
    expect(asked).toBe(1);
    expect(ctl.mode).toBe("native");
    view.unmount();
  });
});

describe("useFullscreen: background", () => {
  it("a transparent root takes the page's background while full screen (no black backdrop, no page showing through)", async () => {
    document.body.style.backgroundColor = "rgb(250, 250, 250)";
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    expect(viewer().style.backgroundColor).toBe("rgb(250, 250, 250)");
    act(() => button().click());
    await flush();
    expect(viewer().style.backgroundColor).toBe("");
    document.body.style.backgroundColor = "";
    view.unmount();
  });

  it("falls back to white when nothing above has a colour, and leaves a root with its own colour alone", async () => {
    const view = mount(<Viewer />);
    act(() => button().click());
    await flush();
    expect(viewer().style.backgroundColor).toBe("rgb(255, 255, 255)");
    act(() => button().click());
    await flush();
    viewer().style.backgroundColor = "rgb(1, 2, 3)";
    act(() => button().click());
    await flush();
    expect(viewer().style.backgroundColor).toBe("rgb(1, 2, 3)");
    view.unmount();
  });
});

describe("useFullscreen: enabled", () => {
  it("enabled: false touches nothing: no handle attribute, no full screen", async () => {
    const view = mount(<Viewer options={{ enabled: false, defaultFullscreen: true }} />);
    await flush();
    expect(viewer().hasAttribute("data-fancy-3d-fullscreen")).toBe(false);
    expect(document.fullscreenElement).toBe(null);
    expect(viewer().style.position).toBe("");
    view.unmount();
  });
});

describe("FullscreenButton", () => {
  it("renders nothing outside a viewer", () => {
    const view = mount(<FullscreenButton />);
    expect(document.querySelector("[data-fancy-3d-fullscreen-button]")).toBe(null);
    view.unmount();
  });

  it("takes labels", () => {
    const view = mount(<Viewer options={{ labels: { enter: "Plein écran", exit: "Quitter" } }} />);
    expect(button().getAttribute("aria-label")).toBe("Plein écran");
    view.unmount();
  });
});

describe("<Canvas> (DOM renderer)", () => {
  it("Canvas.Controls shows a full-screen button that full-screens the canvas root with its overlays", async () => {
    const onChange = vi.fn();
    const view = mount(
      <Canvas onFullscreenChange={onChange}>
        <Canvas.Node id="a" x={0} y={0}>
          a
        </Canvas.Node>
        <Canvas.Controls />
        <Canvas.Minimap />
      </Canvas>,
    );
    const root = document.querySelector<HTMLElement>("[data-react-fancy-canvas]")!;
    const btn = root.querySelector<HTMLButtonElement>("[data-fancy-3d-fullscreen-button]")!;
    expect(btn).not.toBe(null);
    act(() => btn.click());
    await flush();
    expect(document.fullscreenElement).toBe(root);
    expect(root.contains(document.querySelector("[data-react-fancy-canvas-controls]"))).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true, { source: "user" });
    view.unmount();
  });

  it("showFullscreen={false} hides it; the Fit all button no longer wears the full-screen icon", () => {
    const view = mount(
      <Canvas>
        <Canvas.Controls showFullscreen={false} />
      </Canvas>,
    );
    expect(document.querySelector("[data-fancy-3d-fullscreen-button]")).toBe(null);
    const fit = document.querySelector('[aria-label="Fit all"]')!;
    expect(fit.querySelector(".lucide-maximize")).toBe(null);
    view.unmount();
  });

  it("is controlled through the fullscreen prop", async () => {
    const view = mount(
      <Canvas fullscreen={false}>
        <Canvas.Controls />
      </Canvas>,
    );
    view.rerender(
      <Canvas fullscreen>
        <Canvas.Controls />
      </Canvas>,
    );
    await flush();
    expect(document.fullscreenElement).toBe(document.querySelector("[data-react-fancy-canvas]"));
    view.unmount();
  });
});
