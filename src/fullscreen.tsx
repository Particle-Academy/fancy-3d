/**
 * `@particle-academy/fancy-3d/fullscreen` — full screen for every fancy-3d
 * viewer, in one place.
 *
 * It full-screens the viewer's ROOT container, never the bare canvas, so
 * everything the viewer renders inside it comes along: the controls overlay,
 * labels, breadcrumbs, fact cards, Monitors. The DOM `<Canvas>`, the
 * fancy-3d-three and fancy-3d-babylon `<Stage>` / `<SceneView>`, and
 * fancy-graph's views all use this hook, so they behave alike.
 *
 * - The browser Fullscreen API where it is available (and Safari's prefixed
 *   one); where it is missing or refuses (iPhone Safari, an iframe without
 *   `allow="fullscreen"`, an agent asking without a user gesture), an
 *   "expanded" mode: the root becomes a fixed, full-viewport box.
 * - Esc and the button both exit. In native mode the browser handles Esc; in
 *   expanded mode this hook does, unless the key is meant for an open popup.
 * - Keyboard focus stays where it was (the button does not take it), and moves
 *   into the viewer if it was outside.
 * - The root changes size, so a renderer that observes its container resizes
 *   and re-aims its camera; a `resize` event is also sent for renderers that
 *   only listen to the window.
 *
 * This module depends on React alone: no react-fancy, no engine.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from "react";

/** How a viewer is full screen: the browser's Fullscreen API, or the fixed full-viewport fallback. */
export type FullscreenMode = "native" | "expanded";

/** Who asked: a click or key (`"user"`), code or an agent (`"api"`), or the browser's own exit (`"browser"`). */
export type FullscreenSource = "user" | "api" | "browser";

export interface FullscreenChangeMeta {
  source: FullscreenSource;
}

export interface FullscreenLabels {
  /** Accessible name of the button while not full screen. Default `"Enter full screen"`. */
  enter: string;
  /** Accessible name of the button while full screen. Default `"Exit full screen"`. */
  exit: string;
}

export const DEFAULT_FULLSCREEN_LABELS: FullscreenLabels = { enter: "Enter full screen", exit: "Exit full screen" };

export interface UseFullscreenOptions {
  /** Controlled flag. Pair with `onFullscreenChange`. */
  fullscreen?: boolean;
  /** Initial flag when uncontrolled. Default false. */
  defaultFullscreen?: boolean;
  /**
   * Every requested change, with who asked: the button, Esc, a handle call, or
   * the user leaving the browser's own full screen (`source: "browser"`, which a
   * controlled host should follow).
   */
  onFullscreenChange?: (fullscreen: boolean, meta: FullscreenChangeMeta) => void;
  /** `"auto"` (default): the Fullscreen API where the browser allows it, else expanded. `"expanded"`: never the API. */
  mode?: "auto" | "expanded";
  /** Esc leaves expanded mode. Default true. (In native mode Esc is the browser's and always exits.) */
  closeOnEscape?: boolean;
  /** Stacking order in expanded mode. Default 50, as react-fancy's Modal: its popups (also 50) open above. */
  zIndex?: number;
  labels?: Partial<FullscreenLabels>;
  /**
   * False makes the hook inert: no attribute, no listener, no full screen. For
   * a viewer nested in another that owns full screen (a Stage inside
   * fancy-graph's GraphView3D), which then uses the outer controller. Default true.
   */
  enabled?: boolean;
}

export interface FullscreenController {
  /** The requested state. */
  fullscreen: boolean;
  /** The mechanism in effect, or null when not full screen (or while the browser is still deciding). */
  mode: FullscreenMode | null;
  /** Whether this browser offers the Fullscreen API here. False on the server and before mount. */
  nativeSupported: boolean;
  /** The handle method. Source `"api"` unless given. */
  setFullscreen(on: boolean, meta?: Partial<FullscreenChangeMeta>): void;
  /** What the button calls. Source `"user"` unless given. */
  toggle(meta?: Partial<FullscreenChangeMeta>): void;
  /** The root while full screen, else null: portal popups into it so they stay visible. */
  portalContainer: HTMLElement | null;
  labels: FullscreenLabels;
}

/** The nearest viewer's full-screen controller. A Stage or view provides one; overlays read it. */
export const FullscreenContext = createContext<FullscreenController | null>(null);

/** The nearest viewer's controller, or null outside one. */
export function useFullscreenContext(): FullscreenController | null {
  return useContext(FullscreenContext);
}

type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => void };

function fullscreenElement(): Element | null {
  if (typeof document === "undefined") return null;
  const d = document as FsDocument;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
}

/** Whether `el` can go full screen through the browser API. */
export function nativeFullscreenSupported(el?: HTMLElement | null): boolean {
  if (typeof document === "undefined") return false;
  const d = document as FsDocument;
  const enabled = d.fullscreenEnabled ?? d.webkitFullscreenEnabled;
  if (enabled === false || enabled === undefined) return false;
  const target = (el ?? document.documentElement) as FsElement;
  return typeof target.requestFullscreen === "function" || typeof target.webkitRequestFullscreen === "function";
}

/**
 * Whether the page has no transient user activation right now: an agent's or a
 * timer's request, which the browser would refuse (and Chrome would warn about
 * in the console). False where the browser cannot tell (no
 * `navigator.userActivation`), so those still try the API.
 */
function lacksUserGesture(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
  return ua !== undefined && ua !== null && ua.isActive === false;
}

function requestNative(el: HTMLElement): Promise<void> {
  const e = el as FsElement;
  try {
    if (typeof e.requestFullscreen === "function") return Promise.resolve(e.requestFullscreen());
    if (typeof e.webkitRequestFullscreen === "function") {
      e.webkitRequestFullscreen();
      return Promise.resolve();
    }
  } catch (err) {
    return Promise.reject(err);
  }
  return Promise.reject(new Error("no Fullscreen API"));
}

function exitNative() {
  const d = document as FsDocument;
  try {
    if (typeof d.exitFullscreen === "function") Promise.resolve(d.exitFullscreen()).catch(() => {});
    else d.webkitExitFullscreen?.();
  } catch {
    /* already out */
  }
}

const EXPANDED: Array<[keyof CSSStyleDeclaration & string, string]> = [
  ["position", "fixed"],
  ["top", "0px"],
  ["right", "0px"],
  ["bottom", "0px"],
  ["left", "0px"],
  ["width", "100%"],
  ["height", "100%"],
  ["maxWidth", "none"],
  ["maxHeight", "none"],
  ["margin", "0px"],
  ["borderRadius", "0px"],
  ["boxSizing", "border-box"],
];

function isTransparent(color: string): boolean {
  if (!color || color === "transparent") return true;
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (!m) return false;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length === 4 && Number.parseFloat(parts[3]) === 0;
}

/** The first opaque background above `el` (the page's surface), else white. */
function surfaceBehind(el: HTMLElement): string {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const c = getComputedStyle(p).backgroundColor;
    if (!isTransparent(c)) return c;
  }
  return "rgb(255, 255, 255)";
}

const FOCUS_TARGET ="canvas[tabindex], [tabindex='0'], button:not([disabled])";

/**
 * Full screen for the element `ref` points at: the viewer's root container.
 * Controlled with `fullscreen` + `onFullscreenChange`, or uncontrolled. The
 * root gets `data-fancy-3d-fullscreen="true|false"` and, while active,
 * `data-fancy-3d-fullscreen-mode="native|expanded"`.
 */
export function useFullscreen<T extends HTMLElement>(ref: RefObject<T | null>, options: UseFullscreenOptions = {}): FullscreenController {
  const { fullscreen: controlled, defaultFullscreen = false, onFullscreenChange, mode: modeOption = "auto", closeOnEscape = true, zIndex = 50, enabled = true } = options;
  const labels: FullscreenLabels = { ...DEFAULT_FULLSCREEN_LABELS, ...(options.labels ?? {}) };
  const [inner, setInner] = useState(defaultFullscreen);
  const fullscreen = controlled ?? inner;
  const [mode, setMode] = useState<FullscreenMode | null>(null);
  const [nativeSupported, setNativeSupported] = useState(false);

  // What the DOM is actually in. "pending": the browser has been asked.
  const actual = useRef<FullscreenMode | "pending" | null>(null);
  const requested = useRef(fullscreen);
  requested.current = fullscreen;
  const latest = useRef({ controlled, onFullscreenChange, modeOption, closeOnEscape, zIndex });
  latest.current = { controlled, onFullscreenChange, modeOption, closeOnEscape, zIndex };
  const saved = useRef<{ style: Array<[string, string]>; pageOverflow: string } | null>(null);
  const focusMemo = useRef<HTMLElement | null>(null);

  const setFullscreen = useCallback((on: boolean, meta?: Partial<FullscreenChangeMeta>) => {
    if (requested.current === on) return;
    const source = meta?.source ?? "api";
    requested.current = on;
    if (latest.current.controlled === undefined) setInner(on);
    latest.current.onFullscreenChange?.(on, { source });
  }, []);
  const toggle = useCallback((meta?: Partial<FullscreenChangeMeta>) => setFullscreen(!requested.current, { source: meta?.source ?? "user" }), [setFullscreen]);

  // Remember what had focus inside the viewer, and put it back after a switch:
  // a canvas the camera controls listen on keeps its keys.
  const rememberFocus = (el: HTMLElement) => {
    const active = document.activeElement;
    focusMemo.current = active instanceof HTMLElement && el.contains(active) ? active : null;
  };
  const restoreFocus = (el: HTMLElement, entering: boolean) => {
    const memo = focusMemo.current;
    if (memo?.isConnected) {
      if (document.activeElement !== memo) memo.focus({ preventScroll: true });
    } else if (entering && !el.contains(document.activeElement)) {
      el.querySelector<HTMLElement>(FOCUS_TARGET)?.focus({ preventScroll: true });
    }
  };

  const notifyResize = () => {
    if (typeof window === "undefined") return;
    const fire = () => window.dispatchEvent(new Event("resize"));
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(fire);
    else fire();
  };

  const expand = (el: HTMLElement) => {
    if (!saved.current) {
      saved.current = {
        style: [...EXPANDED.map(([k]) => k), "zIndex"].map((k) => [k, (el.style as unknown as Record<string, string>)[k]]),
        pageOverflow: document.documentElement.style.overflow,
      };
    }
    const s = el.style as unknown as Record<string, string>;
    for (const [k, v] of EXPANDED) s[k] = v;
    s.zIndex = String(latest.current.zIndex);
    document.documentElement.style.overflow = "hidden";
    actual.current = "expanded";
    el.setAttribute("data-fancy-3d-fullscreen-mode", "expanded");
    setMode("expanded");
    restoreFocus(el, true);
    notifyResize();
  };

  const collapse = (el: HTMLElement) => {
    const memo = saved.current;
    if (memo) {
      const s = el.style as unknown as Record<string, string>;
      for (const [k, v] of memo.style) s[k] = v;
      document.documentElement.style.overflow = memo.pageOverflow;
      saved.current = null;
    }
  };

  // A transparent root would show the browser's black backdrop (native) or the
  // page through it (expanded): give it the page's own surface while full screen.
  const backdrop = useRef<string | null>(null);
  const applyBackdrop = (el: HTMLElement) => {
    if (backdrop.current !== null || !isTransparent(getComputedStyle(el).backgroundColor)) return;
    backdrop.current = el.style.backgroundColor;
    el.style.backgroundColor = surfaceBehind(el);
  };
  const restoreBackdrop = (el: HTMLElement) => {
    if (backdrop.current === null) return;
    el.style.backgroundColor = backdrop.current;
    backdrop.current = null;
  };

  const enterDom = (el: HTMLElement) => {
    if (actual.current !== null) return;
    rememberFocus(el);
    el.setAttribute("data-fancy-3d-fullscreen", "true");
    applyBackdrop(el);
    // No gesture (an agent's request): the browser would refuse and warn, so expand directly.
    if (latest.current.modeOption === "auto" && nativeFullscreenSupported(el) && !lacksUserGesture()) {
      actual.current = "pending";
      requestNative(el).then(
        () => {
          // Some engines resolve without firing the event; settle here too.
          if (actual.current === "pending" && fullscreenElement() === el) settleNative(el);
        },
        () => {
          if (actual.current === "pending" && requested.current) expand(el);
        },
      );
    } else {
      expand(el);
    }
  };

  const settleNative = (el: HTMLElement) => {
    actual.current = "native";
    el.setAttribute("data-fancy-3d-fullscreen-mode", "native");
    setMode("native");
    restoreFocus(el, true);
  };

  const leaveDom = (el: HTMLElement) => {
    const was = actual.current;
    if (was === null) return;
    rememberFocus(el);
    actual.current = null;
    if (was === "native" || was === "pending") {
      if (fullscreenElement() === el) exitNative();
    }
    collapse(el);
    restoreBackdrop(el);
    el.setAttribute("data-fancy-3d-fullscreen", "false");
    el.removeAttribute("data-fancy-3d-fullscreen-mode");
    setMode(null);
    restoreFocus(el, false);
    notifyResize();
  };

  // Mount: the handle attribute, whether the API exists, the browser's own exits.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    if (!el.hasAttribute("data-fancy-3d-fullscreen")) el.setAttribute("data-fancy-3d-fullscreen", "false");
    setNativeSupported(nativeFullscreenSupported(el));
    const onChange = () => {
      const now = fullscreenElement();
      if (now === el) {
        if (actual.current === "pending") settleNative(el);
        // Asked to leave while the browser was still entering.
        else if (actual.current === null) exitNative();
      } else if (actual.current === "native") {
        // Left through the browser: Esc, F11, the close pill.
        actual.current = null;
        restoreBackdrop(el);
        el.setAttribute("data-fancy-3d-fullscreen", "false");
        el.removeAttribute("data-fancy-3d-fullscreen-mode");
        setMode(null);
        setFullscreen(false, { source: "browser" });
        restoreFocus(el, false);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
      leaveDom(el);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // Follow the requested state.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    if (fullscreen) enterDom(el);
    else leaveDom(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreen, enabled]);

  // Esc leaves expanded mode. Capture phase at the window, so it is handled
  // once, before a canvas's own Esc (clear the selection) runs: the same as
  // native full screen, where the browser takes Esc.
  useEffect(() => {
    if (mode !== "expanded") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || !latest.current.closeOnEscape) return;
      const target = e.target instanceof Element ? e.target : null;
      // An open popup owns this Esc: a react-fancy portal, or a trigger whose listbox is open.
      if (target?.closest("[data-react-fancy-portal]")) return;
      if (target?.closest('[aria-expanded="true"]')) return;
      e.preventDefault();
      e.stopPropagation();
      setFullscreen(false, { source: "user" });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [mode, setFullscreen]);

  return {
    fullscreen,
    mode: fullscreen ? mode : null,
    nativeSupported,
    setFullscreen,
    toggle,
    portalContainer: fullscreen && mode ? ref.current : null,
    labels,
  };
}

/* ------------------------------------------------------------------ */
/* The button                                                           */
/* ------------------------------------------------------------------ */

export type FullscreenButtonPlacement = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "inline";

export interface FullscreenButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children"> {
  /** The controller to drive. Default: the nearest viewer's (`FullscreenContext`). */
  controller?: FullscreenController | null;
  /** A corner of the viewer, or `"inline"` to sit in a toolbar. Default `"bottom-right"`. */
  placement?: FullscreenButtonPlacement;
}

const CORNERS: Record<Exclude<FullscreenButtonPlacement, "inline">, CSSProperties> = {
  "top-left": { top: 12, left: 12 },
  "top-right": { top: 12, right: 12 },
  "bottom-left": { bottom: 12, left: 12 },
  "bottom-right": { bottom: 12, right: 12 },
};

/**
 * Focus ring and hover for the button. A scoped `<style>` rather than utility
 * classes: consumers are not guaranteed to scan this package's dist, and a
 * class nobody generates is a ring nobody sees. Colours are CSS variables a
 * host can set.
 */
const BUTTON_CSS =
  "[data-fancy-3d-fullscreen-button]:hover { background: var(--fancy-3d-control-bg-hover, rgb(39 39 42 / 0.9)); }" +
  " [data-fancy-3d-fullscreen-button]:focus-visible { outline: 2px solid var(--fancy-focus, var(--color-blue-500, var(--fancy-p-info-500,#3b82f6))); outline-offset: 2px; }";

function Icon({ exit }: { exit: boolean }) {
  // Four corners pointing out (enter) or in (exit).
  const d = exit ? "M8 3v5H3M21 8h-5V3M16 21v-5h5M3 16h5v5" : "M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5";
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

/**
 * The full-screen toggle. Renders nothing outside a viewer. Carries
 * `data-fancy-3d-fullscreen-button` and `data-fullscreen="true|false"`, and
 * leaves keyboard focus where it was, so the camera keys keep working.
 */
export function FullscreenButton({ controller, placement = "bottom-right", style, className, onClick, onMouseDown, ...rest }: FullscreenButtonProps) {
  const fromContext = useFullscreenContext();
  const fs = controller === undefined ? fromContext : controller;
  if (!fs) return null;
  const label = fs.fullscreen ? fs.labels.exit : fs.labels.enter;
  const position: CSSProperties = placement === "inline" ? {} : { position: "absolute", zIndex: 1, ...CORNERS[placement] };
  return (
    <>
      <style data-fancy-3d-fullscreen-css="">{BUTTON_CSS}</style>
      <button
        {...rest}
        type="button"
        className={className}
        aria-label={label}
        aria-pressed={fs.fullscreen}
        title={label}
        data-fancy-3d-fullscreen-button=""
        data-fullscreen={fs.fullscreen ? "true" : "false"}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 32,
          height: 32,
          padding: 0,
          border: "1px solid var(--fancy-3d-control-border, rgb(255 255 255 / 0.16))",
          borderRadius: 6,
          background: "var(--fancy-3d-control-bg, rgb(24 24 27 / 0.72))",
          color: "var(--fancy-3d-control-fg, #fafafa)",
          cursor: "pointer",
          pointerEvents: "auto",
          ...position,
          ...style,
        }}
        onMouseDown={(e: ReactMouseEvent<HTMLButtonElement>) => {
          onMouseDown?.(e);
          // A pointer click must not take focus from the canvas: its keys drive the camera.
          e.preventDefault();
        }}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) fs.toggle({ source: "user" });
        }}
      >
        <Icon exit={fs.fullscreen} />
      </button>
    </>
  );
}
