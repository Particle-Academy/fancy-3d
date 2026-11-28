/**
 * The scene theme — defined ONCE, here, for every renderer.
 *
 * The DOM renderer draws a widget with react-fancy, which is light by default
 * and dark under a `.dark` / `[data-theme="dark"]` ancestor. A WebGL renderer
 * paints the same widget onto a texture, so it has no stylesheet to inherit
 * from: it needs the colours spelled out. These palettes are those colours,
 * taken from the react-fancy defaults the DOM renderer shows (zinc surfaces,
 * white / zinc-900 cards), and `resolveSceneTheme` reads the mode the same way
 * react-fancy's `dark` variant does. An adapter that invents its own colours
 * renders a different scene, which is the bug this module exists to prevent.
 */

export type SceneTheme = "light" | "dark";

/** Every colour a painted widget or a WebGL stage needs, for one theme. */
export interface ScenePalette {
  /** The surface behind the scene (the canvas / clear colour). */
  canvas: string;
  /** Dot-grid colour on the canvas, as the DOM `<Canvas>` draws it. */
  grid: string;
  /** Card face. */
  card: string;
  /** Card outline. */
  cardBorder: string;
  /** Extruded card sides and back. */
  edge: string;
  /** Primary text (values, names, headings). */
  text: string;
  /** Body text. */
  body: string;
  /** Labels, captions, secondary text. */
  muted: string;
  /** Inset panels inside a card (kanban columns, inputs). */
  subtle: string;
  /** Accent (selection ring, primary button, default chart colour). */
  accent: string;
  /** Text on the accent colour. */
  onAccent: string;
  /** Avatar fallback disc. */
  avatar: string;
  /** Avatar initials. */
  avatarText: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  /** Code block background and text. */
  code: string;
  codeText: string;
}

export const SCENE_PALETTES: Record<SceneTheme, ScenePalette> = {
  light: {
    canvas: "#fafafa",
    grid: "rgba(161, 161, 170, 0.3)",
    card: "#ffffff",
    cardBorder: "#e4e4e7",
    edge: "#d4d4d8",
    text: "#18181b",
    body: "#3f3f46",
    muted: "#71717a",
    subtle: "#f4f4f5",
    accent: "#6366f1",
    onAccent: "#ffffff",
    avatar: "#e4e4e7",
    avatarText: "#3f3f46",
    success: "#059669",
    warning: "#d97706",
    danger: "#e11d48",
    info: "#2563eb",
    code: "#18181b",
    codeText: "#f4f4f5",
  },
  dark: {
    canvas: "#09090b",
    grid: "rgba(161, 161, 170, 0.3)",
    card: "#18181b",
    cardBorder: "#3f3f46",
    edge: "#27272a",
    text: "#f4f4f5",
    body: "#d4d4d8",
    muted: "#a1a1aa",
    subtle: "#27272a",
    accent: "#818cf8",
    onAccent: "#ffffff",
    avatar: "#3f3f46",
    avatarText: "#e4e4e7",
    success: "#10b981",
    warning: "#f59e0b",
    danger: "#f43f5e",
    info: "#60a5fa",
    code: "#09090b",
    codeText: "#f4f4f5",
  },
};

/** The selector react-fancy's `dark` variant matches (`.dark` or `[data-theme="dark"]`). */
export const DARK_THEME_SELECTOR = '.dark, [data-theme="dark"]';

/**
 * The theme a scene renders in. An explicit theme wins; otherwise the mode is
 * read exactly as the DOM renderer's react-fancy cards read it — a `.dark` or
 * `[data-theme="dark"]` on `el` or any ancestor (the document root when no
 * element is given) — and is light when there is no document.
 */
export function resolveSceneTheme(theme?: SceneTheme | "auto", el?: Element | null): SceneTheme {
  if (theme === "light" || theme === "dark") return theme;
  const start: Element | null =
    el ?? (typeof document !== "undefined" ? document.documentElement : null);
  if (!start) return "light";
  return start.closest(DARK_THEME_SELECTOR) ? "dark" : "light";
}

/** The palette for a theme (resolving `"auto"` / undefined as `resolveSceneTheme` does). */
export function scenePalette(theme?: SceneTheme | "auto", el?: Element | null): ScenePalette {
  return SCENE_PALETTES[resolveSceneTheme(theme, el)];
}
