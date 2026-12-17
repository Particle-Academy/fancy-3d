// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { SCENE_PALETTES, SCENE_PALETTE_TOKENS, scenePalette } from "../src/theme";

/** The palettes this module exported before they read kit tokens. */
const SHIPPED = {
  light: {
    canvas: "#fafafa", grid: "rgba(161, 161, 170, 0.3)", card: "#ffffff", cardBorder: "#e4e4e7",
    edge: "#d4d4d8", text: "#18181b", body: "#3f3f46", muted: "#71717a", subtle: "#f4f4f5",
    accent: "#6366f1", onAccent: "#ffffff", avatar: "#e4e4e7", avatarText: "#3f3f46",
    success: "#059669", warning: "#d97706", danger: "#e11d48", info: "#2563eb",
    code: "#18181b", codeText: "#f4f4f5",
  },
  dark: {
    canvas: "#09090b", grid: "rgba(161, 161, 170, 0.3)", card: "#18181b", cardBorder: "#3f3f46",
    edge: "#27272a", text: "#f4f4f5", body: "#d4d4d8", muted: "#a1a1aa", subtle: "#27272a",
    accent: "#818cf8", onAccent: "#ffffff", avatar: "#3f3f46", avatarText: "#e4e4e7",
    success: "#10b981", warning: "#f59e0b", danger: "#f43f5e", info: "#60a5fa",
    code: "#09090b", codeText: "#f4f4f5",
  },
};

afterEach(() => {
  document.documentElement.removeAttribute("style");
  document.documentElement.className = "";
  document.body.innerHTML = "";
});

describe("scene palettes read kit tokens", () => {
  it("SCENE_PALETTES is exactly what it always exported", () => {
    expect(SCENE_PALETTES).toEqual(SHIPPED);
  });

  it("light colours read light tokens and dark colours read -dark ones", () => {
    for (const v of Object.values(SCENE_PALETTE_TOKENS.light)) expect(v).not.toMatch(/--fancy-[a-z-]+-dark,/);
    expect(SCENE_PALETTE_TOKENS.dark.card).toMatch(/--fancy-surface-dark,/);
  });

  it("with no token set, scenePalette equals the shipped palette in each mode", () => {
    expect(scenePalette("light")).toEqual(SHIPPED.light);
    expect(scenePalette("dark")).toEqual(SHIPPED.dark);
  });

  it("follows a host token in the mode it belongs to", () => {
    document.documentElement.style.setProperty("--fancy-surface", "#fffdf5");
    document.documentElement.style.setProperty("--fancy-surface-dark", "#101820");
    expect(scenePalette("light").card).toBe("#fffdf5");
    expect(scenePalette("dark").card).toBe("#101820");
    expect(scenePalette("light").text).toBe(SHIPPED.light.text);
  });

  it("auto mode under .dark reads the dark tokens at the element", () => {
    document.documentElement.className = "dark";
    const host = document.createElement("div");
    host.style.setProperty("--fancy-p-success-500", "#22aa66");
    document.body.append(host);
    expect(scenePalette("auto", host).success).toBe("#22aa66");
  });
});
