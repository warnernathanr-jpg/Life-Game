"use client";

// iPhone app only: a picture of the city for the home screen widget, taken a moment after the City page's map settles.
import { addAfterEffect, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { isNativeApp } from "@/lib/native";
import { setWidgetCityPicture } from "@/lib/native-widgets";

const SETTLE_MS = 4000; // models, textures and shadows are in by then
const MAX_WIDTH = 900; // iOS refuses very large pictures in widgets

export function WidgetPicture({ version }: { version: unknown }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!isNativeApp()) return;
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      // Copied right after a frame is drawn: the browser clears the 3D canvas once it has been shown.
      stop = addAfterEffect(() => {
        stop?.();
        stop = undefined;
        const jpeg = toJpeg(gl.domElement);
        if (jpeg) void setWidgetCityPicture(jpeg);
      });
      invalidate();
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [gl, invalidate, version]);
  return null;
}

function toJpeg(source: HTMLCanvasElement): string | null {
  const scale = Math.min(1, MAX_WIDTH / source.width);
  const copy = document.createElement("canvas");
  copy.width = Math.round(source.width * scale);
  copy.height = Math.round(source.height * scale);
  const ctx = copy.getContext("2d");
  if (!ctx || !copy.width || !copy.height) return null;
  ctx.drawImage(source, 0, 0, copy.width, copy.height);
  return copy.toDataURL("image/jpeg", 0.85).split(",")[1] ?? null;
}
