"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FORMULA_VISUALIZATIONS } from "@/lib/visualizations";
import { renderFormulaScene } from "@/lib/visualizers";

interface FormulaVisualizerProps {
  formulaId: string;
  siValues: Record<string, number>;
  ink: string;
  inkMuted: string;
  surfaceOverlay: string;
  borderColor: string;
}

export function FormulaVisualizer({
  formulaId,
  siValues,
  ink,
  inkMuted,
  surfaceOverlay,
  borderColor,
}: FormulaVisualizerProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0.85);
  const [paused, setPaused] = useState(false);

  const spec = FORMULA_VISUALIZATIONS[formulaId] ?? {
    scene: "linear-motion" as const,
    realWorld: "Model zjawiska fizycznego w warunkach idealnych.",
  };

  const renderAtTime = useCallback(
    (t: number) => {
      const wrapper = wrapperRef.current;
      const canvas = canvasRef.current;
      if (!wrapper || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const w = Math.max(120, wrapper.clientWidth);
      const h = Math.max(120, wrapper.clientHeight);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.font = "12px GeistSerif, Georgia, serif";

      renderFormulaScene(formulaId, {
        ctx,
        w,
        h,
        t,
        siValues,
        ink,
        inkMuted,
        cx: w * 0.5,
        cy: h * 0.5,
        unit: Math.min(w, h),
      });
    },
    [formulaId, siValues, ink, inkMuted]
  );

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const observer = new ResizeObserver(() => {
      renderAtTime(elapsedRef.current);
    });
    observer.observe(wrapper);

    let rafId = 0;
    const baseElapsed = elapsedRef.current;
    const start = performance.now();

    const frame = (now: number) => {
      const currentT = paused
        ? elapsedRef.current
        : baseElapsed + (now - start) / 1000;
      elapsedRef.current = currentT;
      renderAtTime(currentT);
      if (!paused) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [renderAtTime, paused]);

  return (
    <div
      className="nodrag nopan border-t px-5 py-4 space-y-3"
      style={{ borderColor }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={wrapperRef}
        className="relative h-[220px] sm:h-[248px] w-full rounded-xl overflow-hidden border"
        style={{ backgroundColor: surfaceOverlay, borderColor }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          aria-label={`Animacja dla ${formulaId}`}
        />
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          style={{ backgroundColor: surfaceOverlay, color: ink }}
          className="absolute bottom-2.5 right-2.5 inline-flex size-8 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
          title={paused ? "Wznów animację" : "Zatrzymaj animację"}
        >
          {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </button>
      </div>
      <div
        className="rounded-lg px-3 py-2 text-[16px]"
        style={{ backgroundColor: surfaceOverlay, color: ink }}
      >
        <span className="font-semibold">Gdzie w praktyce: </span>
        {spec.realWorld}
      </div>
    </div>
  );
}
