import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../src");
const SOURCES: Record<string, string> = Object.fromEntries(
  (readdirSync(SRC, { recursive: true }) as string[])
    .map((file) => file.split("\\").join("/"))
    .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\./.test(file))
    .map((file) => [file, readFileSync(join(SRC, file), "utf8")]),
);

/**
 * Text and the surface under it must follow the theme together. If one reads a
 * `--fancy-*` token and the other is a fixed colour, a host that sets the token
 * can make the text unreadable. So no chrome colour here may be fixed, and a
 * light role always comes with its `-dark` partner. What may stay fixed is
 * listed in ALLOWED with its reason; a stale entry fails too.
 */
const HUE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|secondary";
const PROP = "bg|text|border(?:-[trblxy])?|ring(?:-offset)?|outline|divide|from|via|to|fill|stroke";
const FIXED = new RegExp(
  `(?<![\\w-])(?:${PROP})-(?:(?:${HUE})-\\d{2,3}|white|black)(?:/\\d+)?(?![\\w-])|#[0-9a-fA-F]{3,8}(?![\\w-])|rgba?\\([^)]*\\)`,
  "g",
);
const VAR = /var\(\s*(--fancy-(?!3d-|grid-)[\w-]+)\s*,(?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\)/g;

const uncomment = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

/** Colours no token reaches: the fallback inside `var(--fancy-x, ...)` does not count, a comment does not either. */
const fixedIn = (source: string) => uncomment(source).replace(VAR, "var($1)").match(FIXED) ?? [];

/** A light role with no dark partner on the same element keeps its light value in dark mode. */
function unpairedIn(source: string): string[] {
  const joined = uncomment(source).replace(/"\s*\+\s*"/g, "");
  return [...joined.matchAll(/"[^"\n]*"|'[^'\n]*'|`[^`]*`/g)].flatMap(([literal]) =>
    [...literal.matchAll(/([\w:/&[\]-]*:)?(!?)(bg|text|border)-\[(?:color|image):[^\]]*?var\(--fancy-(surface|text|border)((?:-[a-z]+)*),/g)]
      .filter((m) => !m[5]!.endsWith("-dark") && !(m[1] ?? "").includes("dark:"))
      .filter((m) => !new RegExp(`dark:[^\\s"'\`]*${m[3]}-\\[(?:color|image):[^\\]]*?var\\(--fancy-(?:[\\w-]+-dark|p-)`).test(literal))
      .map((m) => m[0]),
  );
}

const ALLOWED: Record<string, string[]> = {
  // Scene content: edge markers and the dot grid.
  "canvas/Canvas.tsx": ["#71717a", "rgb(161 161 170 / 0.3)"],
  "dom.tsx": [
    // A screen is a scene object: its bezel, panel, text, glare and light are fixed together.
    "#0b0f17", "#020617", "text-zinc-100", "text-zinc-400", "from-white/5", "#10b981", "#475569",
    // The default series colour, and the text on a page's own accent colour.
    "#6366f1", "bg-white/20", "text-white", "text-white/85", "#0f172a",
    // The selection ring.
    "ring-indigo-500",
  ],
  // The same objects, painted. #71717a is a screen's image label; the last one is withAlpha building a colour.
  "paint.ts": ["#ffffff", "#0f172a", "#0b0f17", "#020617", "#f4f4f5", "#a1a1aa", "#71717a", "#10b981", "#475569", "rgba(255,255,255,0.2)", "rgba(255,255,255,0.85)", "rgba(${(n >> 16)"],
  // The canvas dot grid, and the indigo accent with the text on it.
  "theme.ts": ["rgba(161, 161, 170, 0.3)", "#6366f1", "#818cf8", "#ffffff"],
  // The full-screen button floats over any scene: fixed text on a fixed dark fill, each with its own --fancy-3d-control-* variable.
  "fullscreen.tsx": ["#fafafa", "rgb(24 24 27 / 0.72)", "rgb(255 255 255 / 0.16)", "rgb(39 39 42 / 0.9)", "rgb(255, 255, 255)"],
  // Not painted: the two probes that tell an invalid colour apart.
  "token-color.ts": ["#000", "#fff"],
};

describe("text and surface follow the theme together", () => {
  it("the scan sees a mixed pair, either way round, and ignores comments", () => {
    expect(fixedIn('"bg-white text-[color:var(--fancy-text,var(--color-zinc-900))]"')).toEqual(["bg-white"]);
    expect(fixedIn('"bg-[color:var(--fancy-surface,var(--color-white))] text-zinc-900"')).toEqual(["text-zinc-900"]);
    expect(fixedIn('{ background: "var(--fancy-surface,#fff)", color: "#111" }')).toEqual(["#111"]);
    expect(fixedIn("// bg-white\n/* text-zinc-900 #fff */")).toEqual([]);
    expect(unpairedIn('"text-[color:var(--fancy-text,inherit)]"')).toHaveLength(1);
  });

  it("no chrome colour is fixed", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(0);
    const found = Object.fromEntries(
      Object.entries(SOURCES)
        .map(([file, source]) => [file, [...new Set(fixedIn(source))].sort()] as const)
        .filter(([, hits]) => hits.length),
    );
    expect(found).toEqual(Object.fromEntries(Object.entries(ALLOWED).map(([file, hits]) => [file, [...hits].sort()])));
  });

  it("every light role has a dark partner", () => {
    const missing = Object.entries(SOURCES).flatMap(([file, source]) => unpairedIn(source).map((hit) => `${file}: ${hit}`));
    expect(missing).toEqual([]);
  });
});
