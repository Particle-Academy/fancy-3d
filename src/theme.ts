import { fallbackTable, resolveTable } from "./token-color";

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

/**
 * The palettes as kit tokens. Each colour reads the react-fancy token whose
 * role it plays (the card face is `--fancy-surface`, body text
 * `--fancy-text-soft`, ...) or the `--fancy-p-*` primitive for its step, with
 * the colour it always had as the fallback. The accent
 * is indigo until a host sets `--fancy-p-accent-*`; the kit has no token for the
 * text on it, so that stays literal.
 */
export const SCENE_PALETTE_TOKENS: Record<SceneTheme, Record<keyof ScenePalette, string>> = {
  light: {
    canvas: "var(--fancy-p-neutral-50,#fafafa)",
    grid: "rgba(161, 161, 170, 0.3)",
    card: "var(--fancy-surface,#ffffff)",
    cardBorder: "var(--fancy-border,#e4e4e7)",
    edge: "var(--fancy-p-neutral-300,#d4d4d8)",
    text: "var(--fancy-text,#18181b)",
    body: "var(--fancy-text-soft,#3f3f46)",
    muted: "var(--fancy-text-muted,#71717a)",
    subtle: "var(--fancy-surface-muted,#f4f4f5)",
    accent: "var(--fancy-p-accent-500,#6366f1)",
    onAccent: "#ffffff",
    avatar: "var(--fancy-p-neutral-200,#e4e4e7)",
    avatarText: "var(--fancy-p-neutral-700,#3f3f46)",
    success: "var(--fancy-p-success-600,#059669)",
    warning: "var(--fancy-p-warning-600,#d97706)",
    danger: "var(--fancy-p-danger-600,#e11d48)",
    info: "var(--fancy-p-info-600,#2563eb)",
    code: "var(--fancy-p-neutral-900,#18181b)",
    codeText: "var(--fancy-p-neutral-100,#f4f4f5)",
  },
  dark: {
    canvas: "var(--fancy-p-neutral-950,#09090b)",
    grid: "rgba(161, 161, 170, 0.3)",
    card: "var(--fancy-surface-dark,#18181b)",
    cardBorder: "var(--fancy-border-dark,#3f3f46)",
    edge: "var(--fancy-p-neutral-800,#27272a)",
    text: "var(--fancy-text-dark,#f4f4f5)",
    body: "var(--fancy-text-soft-dark,#d4d4d8)",
    muted: "var(--fancy-text-muted-dark,#a1a1aa)",
    subtle: "var(--fancy-surface-muted-dark,#27272a)",
    accent: "var(--fancy-p-accent-400,#818cf8)",
    onAccent: "#ffffff",
    avatar: "var(--fancy-p-neutral-700,#3f3f46)",
    avatarText: "var(--fancy-p-neutral-200,#e4e4e7)",
    success: "var(--fancy-p-success-500,#10b981)",
    warning: "var(--fancy-p-warning-500,#f59e0b)",
    danger: "var(--fancy-p-danger-500,#f43f5e)",
    info: "var(--fancy-p-info-400,#60a5fa)",
    code: "var(--fancy-p-neutral-950,#09090b)",
    codeText: "var(--fancy-p-neutral-100,#f4f4f5)",
  },
};

/**
 * The palettes at their fallbacks: exactly the colours this module has always
 * exported, with no DOM. An adapter that reads these renders what it always did.
 */
export const SCENE_PALETTES: Record<SceneTheme, ScenePalette> = {
  light: fallbackTable(SCENE_PALETTE_TOKENS.light),
  dark: fallbackTable(SCENE_PALETTE_TOKENS.dark),
};

/**
 * A screen widget is dark hardware in either theme, so every part reads a `-dark`
 * role or a primitive, and the panel and the text on it move together. The DOM
 * and the painted screen both read this table.
 */
export const SCREEN_TOKENS = {
  bezel: "var(--fancy-p-neutral-950,#0b0f17)",
  background: "var(--fancy-surface-dark,#020617)",
  title: "var(--fancy-text-dark,#f4f4f5)",
  subtitle: "var(--fancy-text-muted-dark,#a1a1aa)",
  /** Stands in for an image the painted screen cannot show. */
  imageLabel: "var(--fancy-text-faint-dark,#71717a)",
  lightOn: "var(--fancy-p-success-500,#10b981)",
  lightOff: "var(--fancy-p-neutral-600,#475569)",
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

/**
 * The palette for a theme (resolving `"auto"` / undefined as `resolveSceneTheme` does),
 * with each colour resolved against the kit tokens in scope at `el`: a host that sets
 * `--fancy-surface` or a `--fancy-p-*` primitive repaints painted widgets too. With no
 * token set it equals `SCENE_PALETTES[theme]`.
 */
export function scenePalette(theme?: SceneTheme | "auto", el?: Element | null): ScenePalette {
  return resolveTable(SCENE_PALETTE_TOKENS[resolveSceneTheme(theme, el)], el);
}
