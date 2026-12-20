export interface RenderInput {
  crop: Blob;
  allowUpload: boolean;
  signal: AbortSignal;
}
export interface Renderer {
  readonly id: string;
  readonly label: string;
  /** Name every recipient for off-device processing. */
  readonly destination?: string;
  render(input: RenderInput): Promise<Blob>;
}
export function square(
  canvas: HTMLCanvasElement,
  source: ImageBitmap,
  zoom: number,
  x: number,
  y: number,
) {
  const side = Math.min(source.width, source.height) / zoom;
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 512, 512);
  ctx.drawImage(
    source,
    (source.width - side) * x,
    (source.height - side) * y,
    side,
    side,
    0,
    0,
    512,
    512,
  );
}
export function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("PNG export failed"))),
      "image/png",
    ),
  );
}
function filter(id: string, label: string, grid: number): Renderer {
  return {
    id,
    label,
    async render({ crop, signal }) {
      const source = await createImageBitmap(crop);
      const work = document.createElement("canvas");
      work.width = work.height = grid;
      const ctx = work.getContext("2d")!;
      try {
        signal.throwIfAborted();
        ctx.drawImage(source, 0, 0, grid, grid);
      } finally {
        source.close();
      }
      const pixels = ctx.getImageData(0, 0, grid, grid);
      const d = pixels.data;
      const luma = (i: number) => (d[i] + 2 * d[i + 1] + d[i + 2]) / 4;
      for (let i = 0; i < d.length; i += 4) {
        // Forward differences read only unmodified pixels.
        const edge =
          id === "comic" &&
          ((i % (grid * 4) < (grid - 1) * 4 &&
            Math.abs(luma(i) - luma(i + 4)) > 23) ||
            (i + 4 * grid < d.length &&
              Math.abs(luma(i) - luma(i + 4 * grid)) > 23));
        const light = luma(i);
        for (let c = 0; c < 3; c++) {
          const step = id === "comic" ? 64 : 42;
          d[i + c] = edge
            ? [22, 18, 40][c]
            : Math.round((light + 1.45 * (d[i + c] - light)) / step) * step;
        }
      }
      ctx.putImageData(pixels, 0, 0);
      const out = document.createElement("canvas");
      out.width = out.height = 512;
      const target = out.getContext("2d")!;
      target.imageSmoothingEnabled = false;
      target.drawImage(work, 0, 0, 512, 512);
      return png(out);
    },
  };
}
export const arcade = filter("arcade", "Arcade", 48);
export const comicInk = filter("comic", "Comic Ink", 384);
export const defaults: readonly Renderer[] = [arcade, comicInk];

export function bridge(options: {
  id: string;
  label: string;
  destination: string;
  path: string;
  token: () => Promise<string>;
}): Renderer {
  const { id, label, destination, path, token } = options;
  if (!destination.trim()) throw Error("Identify the image recipient");
  return {
    id,
    label,
    destination,
    async render({ crop, allowUpload, signal }) {
      if (allowUpload !== true) throw Error("Upload permission required");
      const url = new URL(path, location.origin);
      if (url.origin !== location.origin || !path.startsWith("/"))
        throw Error("Expected app-owned path");
      const key = await token();
      if (!key.trim()) throw Error("Sign in first");
      const response = await fetch(url, {
        method: "POST",
        mode: "same-origin",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal,
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "image/png",
        },
        body: crop,
      });
      if (!response.ok || response.headers.get("content-type") !== "image/png")
        throw Error("Render failed (" + response.status + ")");
      const blob = await response.blob();
      if (!blob.size || blob.size > 8388608)
        throw Error("Invalid response size");
      return blob;
    },
  };
}
