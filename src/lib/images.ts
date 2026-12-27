"use client";

/**
 * Client-side image pipeline for progress photos.
 * Target: WebP, max 1080px on the long edge, ~200 KB.
 *
 * Phones shoot 4-12 MB HEIC/JPEG. Uploading that to Storage is wasteful and
 * slow on mobile data, and you're never going to zoom into a progress photo.
 */

export interface CompressResult {
  blob: Blob;
  width: number;
  height: number;
  bytes: number;
}

const MAX_EDGE = 1080;
const TARGET_BYTES = 200 * 1024;

export async function compressToWebP(
  file: File | Blob,
  maxEdge = MAX_EDGE,
  targetBytes = TARGET_BYTES,
): Promise<CompressResult> {
  const bitmap = await loadBitmap(file);

  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!ctx) throw new Error("Canvas 2D unavailable");
  ctx.drawImage(bitmap as unknown as CanvasImageSource, 0, 0, width, height);
  if ("close" in bitmap) bitmap.close();

  // Walk quality down until we're under budget. Three attempts is plenty.
  let quality = 0.82;
  let blob = await toBlob(canvas, quality);
  for (let i = 0; i < 4 && blob.size > targetBytes; i++) {
    quality = Math.max(0.4, quality - 0.14);
    blob = await toBlob(canvas, quality);
  }

  return { blob, width, height, bytes: blob.size };
}

async function loadBitmap(file: File | Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      // imageOrientation applies the EXIF rotation so selfies aren't sideways.
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toBlob(canvas: HTMLCanvasElement | OffscreenCanvas, quality: number): Promise<Blob> {
  if (canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: "image/webp", quality });
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/webp",
      quality,
    ),
  );
}

export function prettyBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
