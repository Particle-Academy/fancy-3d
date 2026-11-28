import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/dom.tsx", "src/canvas/index.ts", "src/fullscreen.tsx"],
  // One FullscreenContext across entries: the canvas imports it, and so do the
  // adapters through ./fullscreen. Without splitting each CJS entry would carry
  // its own copy and a provider in one would be invisible to the other.
  splitting: true,
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  external: ["react", "react-dom", "@particle-academy/react-fancy", "lucide-react"],
  treeshake: true,
});
