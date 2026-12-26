/**
 * Canvas-2D painters for every `WidgetSpec` — the texture a WebGL renderer puts
 * on a card. Engine-free (a `CanvasRenderingContext2D` is all it touches), so it
 * lives in the core and every adapter paints the SAME card. It used to be copied
 * into each adapter with its own hard-coded dark colours and its own fixed pixel
 * sizes, so a scene the DOM drew light came out dark, with text twice the size.
 *
 * Metrics are the DOM renderer's, in scene px: paint at a node's `size` and the
 * card matches the react-fancy card the DOM renderer draws for it (16px padding,
 * 12px uppercase labels, 24px KPI value, 40px avatar). Colours come from the
 * scene palette (`theme.ts`). Painting at a larger pixel size scales the whole
 * card, so text stays in proportion at any texture resolution.
 */
import type { WidgetSpec } from "./scene";
import { DEFAULT_NODE_SIZE } from "./frame";
import { SCREEN_TOKENS, scenePalette, type ScenePalette, type SceneTheme } from "./theme";
import { resolveTable } from "./token-color";

const SANS = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

/** Card padding (react-fancy `Card` at its default size). */
const PAD = 16;
/** Card corner radius. */
const RADIUS = 12;

function font(weight: number, px: number, family = SANS) {
  return `${weight} ${px}px ${family}`;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function paintCard(ctx: CanvasRenderingContext2D, w: number, h: number, p: ScenePalette, selected: boolean) {
  roundRect(ctx, 0.5, 0.5, w - 1, h - 1, RADIUS);
  ctx.fillStyle = p.card;
  ctx.fill();
  ctx.strokeStyle = selected ? p.accent : p.cardBorder;
  ctx.lineWidth = selected ? 2 : 1;
  ctx.stroke();
}

/** A section label: 12px, medium, uppercase, muted — the DOM card's title row. */
function paintLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, p: ScenePalette) {
  ctx.fillStyle = p.muted;
  ctx.font = font(500, 12);
  ctx.textBaseline = "top";
  ctx.fillText(text.toUpperCase(), x, y);
}

function withAlpha(hex: string, alpha: number): string {
  // A host's token may hold #rgb or #rrggbbaa as well as #rrggbb.
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex);
  const m = short ? null : /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(hex);
  if (!short && !m) return hex;
  const n = parseInt(m ? m[1] : short!.slice(1).map((c) => c + c).join(""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function paintSparkline(
  ctx: CanvasRenderingContext2D,
  values: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  variant: "line" | "bar" | "area",
  color: string,
) {
  if (values.length === 0 || w <= 0 || h <= 0) return;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = w / Math.max(values.length - 1, 1);
  const yOf = (v: number) => y + h - ((v - min) / range) * h;

  if (variant === "bar") {
    const gap = 2;
    const bw = w / values.length - gap;
    ctx.fillStyle = color;
    values.forEach((v, i) => {
      const bh = Math.max(((v - min) / range) * h, 0.5);
      roundRect(ctx, x + i * (bw + gap), y + h - bh, bw, bh, 1);
      ctx.fill();
    });
    return;
  }

  const trace = () => {
    ctx.beginPath();
    values.forEach((v, i) => (i === 0 ? ctx.moveTo(x + i * step, yOf(v)) : ctx.lineTo(x + i * step, yOf(v))));
  };
  if (variant === "area") {
    trace();
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = withAlpha(color, 0.18);
    ctx.fill();
  }
  trace();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxY?: number,
) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      if (maxY !== undefined && yy > maxY) return;
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line && (maxY === undefined || yy <= maxY)) ctx.fillText(line, x, yy);
}

/** Draw the card for `spec` in scene px (`w` x `h` is the node's box). */
function paintAtScenePx(ctx: CanvasRenderingContext2D, spec: WidgetSpec, w: number, h: number, selected: boolean, p: ScenePalette) {
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  if (spec.kind === "screen") {
    paintScreen(ctx, spec, w, h);
    return;
  }
  if (spec.kind === "callout") {
    const tone =
      spec.tone === "danger" ? p.danger : spec.tone === "warning" ? p.warning : spec.tone === "success" ? p.success : p.info;
    roundRect(ctx, 0.5, 0.5, w - 1, h - 1, RADIUS);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.fillStyle = withAlpha(tone, 0.1);
    ctx.fill();
    ctx.strokeStyle = selected ? p.accent : withAlpha(tone, 0.35);
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = tone;
    ctx.font = font(600, 14);
    ctx.fillText(spec.title, PAD, PAD);
    ctx.fillStyle = p.body;
    ctx.font = font(400, 12);
    wrapText(ctx, spec.body, PAD, PAD + 22, w - PAD * 2, 16, h - PAD - 12);
    return;
  }

  paintCard(ctx, w, h, p, selected);

  switch (spec.kind) {
    case "kpi": {
      paintLabel(ctx, spec.label, PAD, PAD, p);
      ctx.textBaseline = "alphabetic";
      const baseline = PAD + 44;
      ctx.fillStyle = p.text;
      ctx.font = font(700, 24);
      ctx.fillText(spec.value, PAD, baseline);
      if (spec.delta) {
        const valueW = ctx.measureText(spec.value).width;
        ctx.fillStyle = spec.trend === "up" ? p.success : spec.trend === "down" ? p.danger : p.muted;
        ctx.font = font(500, 12);
        ctx.fillText(spec.delta, PAD + valueW + 8, baseline);
      }
      break;
    }
    case "chart": {
      paintLabel(ctx, spec.title, PAD, PAD, p);
      const top = PAD + 16 + 8;
      paintSparkline(ctx, spec.series, PAD, top, w - PAD * 2, h - PAD - top, spec.variant, spec.color ?? p.accent);
      break;
    }
    case "profile": {
      const r = 20;
      const cx = PAD + r;
      const cy = PAD + r;
      ctx.fillStyle = p.avatar;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.avatarText;
      ctx.font = font(500, 14);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(spec.initials, cx, cy);
      ctx.textAlign = "left";
      if (spec.status) {
        const dot = spec.status === "online" ? p.success : spec.status === "away" ? p.warning : p.muted;
        ctx.fillStyle = p.card;
        ctx.beginPath();
        ctx.arc(cx + r * 0.72, cy + r * 0.72, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dot;
        ctx.beginPath();
        ctx.arc(cx + r * 0.72, cy + r * 0.72, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const tx = PAD + r * 2 + 12;
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = p.text;
      ctx.font = font(500, 16);
      ctx.fillText(spec.name, tx, cy - 2);
      ctx.fillStyle = p.muted;
      ctx.font = font(400, 14);
      ctx.fillText(spec.role, tx, cy + 16);
      break;
    }
    case "kanban": {
      const gap = 8;
      const n = Math.max(spec.columns.length, 1);
      const colW = (w - PAD * 2 - (n - 1) * gap) / n;
      spec.columns.forEach((col, i) => {
        const x = PAD + i * (colW + gap);
        ctx.fillStyle = p.subtle;
        roundRect(ctx, x, PAD, colW, h - PAD * 2, 8);
        ctx.fill();
        ctx.fillStyle = p.muted;
        ctx.font = font(600, 10);
        ctx.textBaseline = "top";
        ctx.fillText(col.title.toUpperCase(), x + 8, PAD + 8);
        col.cards.forEach((c, j) => {
          const y = PAD + 28 + j * 32;
          ctx.fillStyle = p.card;
          roundRect(ctx, x + 8, y, colW - 16, 26, 4);
          ctx.fill();
          ctx.strokeStyle = p.cardBorder;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = p.body;
          ctx.font = font(400, 12);
          ctx.fillText(c, x + 16, y + 7);
        });
      });
      break;
    }
    case "table": {
      paintLabel(ctx, spec.title, PAD, PAD, p);
      const n = Math.max(spec.columns.length, 1);
      const colW = (w - PAD * 2) / n;
      ctx.fillStyle = p.muted;
      ctx.font = font(500, 12);
      spec.columns.forEach((c, i) => ctx.fillText(c, PAD + i * colW, PAD + 30));
      ctx.fillStyle = p.body;
      ctx.font = font(400, 12);
      spec.rows.forEach((row, ri) => {
        row.forEach((cell, ci) => ctx.fillText(String(cell), PAD + ci * colW, PAD + 56 + ri * 26));
      });
      break;
    }
    case "form": {
      paintLabel(ctx, spec.title, PAD, PAD, p);
      spec.fields.forEach((f, i) => {
        const y = PAD + 28 + i * 34;
        ctx.fillStyle = p.body;
        ctx.font = font(400, 12);
        ctx.fillText(f.label, PAD, y + 7);
        if (f.type === "switch") {
          ctx.fillStyle = p.accent;
          roundRect(ctx, w - PAD - 36, y + 2, 36, 20, 10);
          ctx.fill();
          ctx.fillStyle = p.onAccent;
          ctx.beginPath();
          ctx.arc(w - PAD - 12, y + 12, 8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.card;
          roundRect(ctx, w - PAD - 112, y, 112, 26, 4);
          ctx.fill();
          ctx.strokeStyle = p.cardBorder;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });
      break;
    }
    case "action": {
      paintLabel(ctx, spec.title, PAD, PAD, p);
      let bx = PAD;
      const by = PAD + 26;
      ctx.font = font(500, 12);
      spec.buttons.forEach((b) => {
        const tw = ctx.measureText(b.label).width + 20;
        if (b.variant === "primary") {
          ctx.fillStyle = p.accent;
          roundRect(ctx, bx, by, tw, 28, 6);
          ctx.fill();
        } else if (b.variant !== "ghost") {
          ctx.fillStyle = p.card;
          roundRect(ctx, bx, by, tw, 28, 6);
          ctx.fill();
          ctx.strokeStyle = p.cardBorder;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.fillStyle = b.variant === "primary" ? p.onAccent : p.text;
        ctx.fillText(b.label, bx + 10, by + 8);
        bx += tw + 8;
      });
      break;
    }
    case "timeline": {
      paintLabel(ctx, spec.title, PAD, PAD, p);
      spec.events.forEach((e, i) => {
        const y = PAD + 28 + i * 28;
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.arc(PAD + 4, y + 7, 4, 0, Math.PI * 2);
        ctx.fill();
        if (i < spec.events.length - 1) {
          ctx.strokeStyle = p.cardBorder;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(PAD + 4, y + 12);
          ctx.lineTo(PAD + 4, y + 28);
          ctx.stroke();
        }
        ctx.fillStyle = p.muted;
        ctx.font = font(500, 11, MONO);
        ctx.fillText(e.at, PAD + 16, y);
        ctx.fillStyle = p.body;
        ctx.font = font(400, 12);
        ctx.fillText(e.label, PAD + 64, y);
      });
      break;
    }
    case "code": {
      paintLabel(ctx, spec.title, PAD, PAD, p);
      const top = PAD + 24;
      ctx.fillStyle = p.code;
      roundRect(ctx, PAD, top, w - PAD * 2, h - PAD - top, 4);
      ctx.fill();
      ctx.fillStyle = p.codeText;
      ctx.font = font(400, 11, MONO);
      spec.code.split("\n").forEach((ln, i) => ctx.fillText(ln, PAD + 8, top + 8 + i * 18));
      break;
    }
    case "image": {
      ctx.fillStyle = p.subtle;
      roundRect(ctx, 1, 1, w - 2, h - 2, RADIUS - 1);
      ctx.fill();
      ctx.fillStyle = p.muted;
      ctx.font = font(400, 12);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(spec.alt, w / 2, h / 2);
      ctx.textAlign = "left";
      break;
    }
    case "text": {
      ctx.fillStyle = p.text;
      ctx.font = font(600, 14);
      ctx.fillText(spec.heading, PAD, PAD);
      ctx.fillStyle = p.body;
      ctx.font = font(400, 12);
      wrapText(ctx, spec.body, PAD, PAD + 22, w - PAD * 2, 16, h - PAD - 12);
      break;
    }
    case "demoPage": {
      const headerH = 34;
      ctx.save();
      roundRect(ctx, 0.5, 0.5, w - 1, h - 1, RADIUS);
      ctx.clip();
      ctx.fillStyle = spec.accent;
      ctx.fillRect(0, 0, w, headerH);
      ctx.restore();
      ctx.font = font(700, 10);
      const chip = spec.category.toUpperCase();
      const chipW = ctx.measureText(chip).width + 16;
      ctx.fillStyle = "rgba(255,255,255,0.2)";
      roundRect(ctx, 12, 8, chipW, 18, 9);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(chip, 20, 12);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = font(400, 10, MONO);
      ctx.textAlign = "right";
      ctx.fillText(spec.path, w - 12, 12);
      ctx.textAlign = "left";
      ctx.fillStyle = p.text;
      ctx.font = font(800, 16);
      ctx.fillText(spec.name, PAD, headerH + PAD);
      ctx.fillStyle = p.muted;
      ctx.font = font(400, 12);
      const ctaH = 22;
      const ctaY = h - PAD - ctaH;
      wrapText(ctx, spec.description, PAD, headerH + PAD + 26, w - PAD * 2, 16, ctaY - 20);
      ctx.font = font(600, 11);
      const cta = "Open demo →";
      ctx.fillStyle = spec.accent;
      roundRect(ctx, PAD, ctaY, ctx.measureText(cta).width + 16, ctaH, 6);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.fillText(cta, PAD + 8, ctaY + 6);
      break;
    }
  }
}

/** A hardware-style screen: dark in either theme. Its tokens are read at the document root. */
function paintScreen(ctx: CanvasRenderingContext2D, spec: Extract<WidgetSpec, { kind: "screen" }>, w: number, h: number) {
  const colors = resolveTable(SCREEN_TOKENS);
  const bezel = spec.bezel ?? colors.bezel;
  const t = spec.bezelThickness ?? 14;
  const on = spec.on ?? true;
  const brightness = spec.brightness ?? (on ? 1 : 0.06);
  const bg = spec.background ?? colors.background;
  ctx.fillStyle = bezel;
  roundRect(ctx, 0, 0, w, h, 16);
  ctx.fill();
  const sw = w - t * 2;
  const sh = h - t * 2;
  ctx.save();
  ctx.fillStyle = bg;
  roundRect(ctx, t, t, sw, sh, 6);
  ctx.fill();
  roundRect(ctx, t, t, sw, sh, 6);
  ctx.clip();
  ctx.translate(t, t);
  ctx.globalAlpha = brightness;
  const c = spec.content;
  if (c.type === "label") {
    ctx.fillStyle = colors.title;
    ctx.font = font(700, 18);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.title, sw / 2, sh / 2 - (c.subtitle ? 10 : 0));
    if (c.subtitle) {
      ctx.fillStyle = colors.subtitle;
      ctx.font = font(400, 12);
      ctx.fillText(c.subtitle, sw / 2, sh / 2 + 12);
    }
  } else if (c.type === "paint") {
    c.paint(ctx, sw, sh);
  } else {
    ctx.fillStyle = colors.imageLabel;
    ctx.font = font(500, 12);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.alt ?? "image", sw / 2, sh / 2);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.textAlign = "left";
  ctx.fillStyle = on ? colors.lightOn : colors.lightOff;
  ctx.beginPath();
  ctx.arc(w - t / 2 - 3, h - t / 2 - 3, 3, 0, Math.PI * 2);
  ctx.fill();
}

export interface PaintWidgetOptions {
  /** Theme or explicit palette. Default: the document's mode, as the DOM renderer reads it. */
  theme?: SceneTheme | "auto" | ScenePalette;
  selected?: boolean;
  /**
   * The node's box in scene px. The card is drawn at these metrics and scaled
   * to fill `w` x `h`, so a texture painted at 2x its node size is simply
   * sharper, never laid out differently. Defaults to the target's height
   * matched to `DEFAULT_NODE_SIZE.h` when not given and the target is not a node.
   */
  scenePx?: { w: number; h: number };
}

function paletteOf(theme: PaintWidgetOptions["theme"]): ScenePalette {
  if (theme && typeof theme === "object") return theme;
  return scenePalette(theme === "light" || theme === "dark" ? theme : undefined);
}

/**
 * Paint `spec` as a card filling `w` x `h` px of `ctx`. The card is laid out at
 * `opts.scenePx` (the node's own size) and scaled to the target, so it reads
 * the same as the DOM card at any texture resolution. Without `scenePx`, a
 * target at or above the default node height is treated as 1:1 scene px, and a
 * smaller one is laid out at that height and scaled down.
 */
export function paintWidget(
  ctx: CanvasRenderingContext2D,
  spec: WidgetSpec,
  w: number,
  h: number,
  opts: PaintWidgetOptions = {},
): void {
  const p = paletteOf(opts.theme);
  const scenePx = opts.scenePx ?? (h >= DEFAULT_NODE_SIZE.h ? { w, h } : { w: (w * DEFAULT_NODE_SIZE.h) / h, h: DEFAULT_NODE_SIZE.h });
  const sx = w / scenePx.w;
  const sy = h / scenePx.h;
  ctx.save();
  ctx.scale(sx, sy);
  paintAtScenePx(ctx, spec, scenePx.w, scenePx.h, opts.selected ?? false, p);
  ctx.restore();
}
