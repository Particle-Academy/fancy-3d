import { ZoomIn, ZoomOut, Scan, RotateCcw } from "lucide-react";
import { FullscreenButton } from "../fullscreen";
import { cn } from "../utils/cn";
import { useCanvas } from "./Canvas.context";
import type { CanvasControlsProps } from "./Canvas.types";

export function CanvasControls({
  className,
  showZoomIn = true,
  showZoomOut = true,
  showReset = true,
  showFitAll = true,
  showFullscreen = true,
}: CanvasControlsProps) {
  const { setViewport, nodeRects, containerRef } = useCanvas();

  const zoomIn = () => setViewport((v) => ({ ...v, zoom: Math.min(3, v.zoom * 1.25) }));
  const zoomOut = () => setViewport((v) => ({ ...v, zoom: Math.max(0.1, v.zoom / 1.25) }));
  const reset = () => setViewport({ panX: 0, panY: 0, zoom: 1 });

  const fitAll = () => {
    const container = containerRef.current;
    if (!container || nodeRects.size === 0) return reset();

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodeRects.forEach((r) => {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.width);
      maxY = Math.max(maxY, r.y + r.height);
    });

    const padding = 40;
    const contentW = maxX - minX + padding * 2;
    const contentH = maxY - minY + padding * 2;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const zoom = Math.min(cw / contentW, ch / contentH, 1.5);
    const panX = (cw - contentW * zoom) / 2 - minX * zoom + padding * zoom;
    const panY = (ch - contentH * zoom) / 2 - minY * zoom + padding * zoom;

    setViewport({ panX, panY, zoom });
  };

  const btnClass =
    "flex h-8 w-8 items-center justify-center rounded-md text-[color:var(--fancy-text-muted,var(--color-zinc-500))] dark:text-[color:var(--fancy-text-muted-dark,var(--color-zinc-500))] hover:bg-[color:var(--fancy-surface-muted,var(--color-zinc-100))] hover:text-[color:var(--fancy-text-soft,var(--color-zinc-700))] dark:hover:bg-[color:var(--fancy-surface-muted-dark,var(--color-zinc-800))] dark:hover:text-[color:var(--fancy-text-soft-dark,var(--color-zinc-300))] transition-colors";

  return (
    <div
      data-react-fancy-canvas-controls=""
      className={cn(
        "absolute bottom-3 left-3 flex gap-1 rounded-lg border border-[color:var(--fancy-border,var(--color-zinc-200))] bg-[color:var(--fancy-surface,var(--color-white))]/90 p-1 shadow-sm dark:border-[color:var(--fancy-border-dark,var(--color-zinc-700))] dark:bg-[color:var(--fancy-surface-dark,var(--color-zinc-900))]/90",
        className,
      )}
    >
      {showZoomIn && (
        <button type="button" onClick={zoomIn} className={btnClass} aria-label="Zoom in">
          <ZoomIn size={16} />
        </button>
      )}
      {showZoomOut && (
        <button type="button" onClick={zoomOut} className={btnClass} aria-label="Zoom out">
          <ZoomOut size={16} />
        </button>
      )}
      {showReset && (
        <button type="button" onClick={reset} className={btnClass} aria-label="Reset view">
          <RotateCcw size={16} />
        </button>
      )}
      {showFitAll && (
        <button type="button" onClick={fitAll} className={btnClass} aria-label="Fit all">
          {/* Not Maximize: that is the full-screen icon, and the toolbar now has a real one. */}
          <Scan size={16} />
        </button>
      )}
      {showFullscreen && (
        <FullscreenButton
          placement="inline"
          className={btnClass}
          style={{ border: "none", background: "transparent", color: "inherit" }}
        />
      )}
    </div>
  );
}

CanvasControls.displayName = "CanvasControls";
