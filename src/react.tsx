import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { defaults, square, png, type Renderer } from "./index.js";

export interface PickerProps {
  renderers?: readonly Renderer[];
  onApprove: (avatar: Blob, rendererId: string) => void;
}
export function AvatarPicker({ renderers = defaults, onApprove }: PickerProps) {
  const [source, setSource] = useState<ImageBitmap>();
  const [params, setParams] = useState([1, 0.5, 0.5]);
  const [id, setId] = useState("");
  const style = renderers.find((r) => r.id === id) ?? renderers[0];
  const [result, setResult] = useState<Blob>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const active = useRef<AbortController | null>(null);
  const revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
      active.current?.abort();
    },
    [],
  );
  useEffect(() => () => source?.close(), [source]);
  useLayoutEffect(() => {
    if (source)
      square(canvas.current!, source, params[0], params[1], params[2]);
  }, [params, source]);
  function clear() {
    active.current?.abort();
    setError("");
    setBusy(false);
    setResult(undefined);
  }
  async function load(file: File) {
    const ticket = ++revision.current;
    clear();
    setSource(undefined);
    setParams([1, 0.5, 0.5]);
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 12 * 1024 * 1024
      )
        throw Error();
      const bitmap = await createImageBitmap(file);
      if (ticket !== revision.current) return bitmap.close();
      if (bitmap.width * bitmap.height > 32000000) {
        bitmap.close();
        throw Error();
      }
      setSource(bitmap);
    } catch {
      if (ticket === revision.current)
        setError("Choose a readable JPEG, PNG or WebP up to 12 MiB and 32 MP.");
    }
  }
  async function render(renderer: Renderer, allowUpload: boolean) {
    clear();
    setBusy(true);
    const job = new AbortController();
    active.current = job;
    const { signal } = job;
    try {
      const crop = await png(canvas.current!);
      signal.throwIfAborted();
      const image = await renderer.render({ crop, signal, allowUpload });
      signal.throwIfAborted();
      if (image.type !== "image/png") throw Error();
      const bitmap = await createImageBitmap(image);
      try {
        signal.throwIfAborted();
        if (bitmap.width !== bitmap.height) throw Error();
        const out = preview.current!;
        square(out, bitmap, 1, 0, 0);
        const avatar = await png(out);
        if (!signal.aborted) setResult(avatar);
      } finally {
        bitmap.close();
      }
    } catch {
      if (!signal.aborted)
        setError("Preview failed. Check your renderer and try again.");
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  return (
    <section aria-label="Avatar picker">
      <label>
        Photo or camera{" "}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
      </label>
      {source && style && (
        <>
          <div style={{ display: "flex", gap: "4%", marginBlock: 16 }}>
            <canvas
              ref={canvas}
              aria-label="Crop"
              style={{ width: "48%", aspectRatio: "1" }}
            />
            <canvas
              ref={preview}
              aria-label="Preview"
              hidden={!result}
              style={{ width: "48%", aspectRatio: "1" }}
            />
          </div>
          {["Zoom", "Horizontal", "Vertical"].map((name, i) => (
            <label key={name}>
              {name}
              <input
                type="range"
                min={i ? 0 : 1}
                max={i ? 1 : 4}
                step=".01"
                value={params[i]}
                onChange={(e) => {
                  clear();
                  setParams(
                    params.map((p, j) =>
                      i === j ? Number(e.target.value) : p,
                    ),
                  );
                }}
              />
            </label>
          ))}
          <label>
            Style{" "}
            <select
              value={style.id}
              onChange={(e) => {
                clear();
                setId(e.target.value);
              }}
            >
              {renderers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          {busy ? (
            <button type="button" onClick={clear}>
              Cancel preview
            </button>
          ) : style.destination ? (
            <button type="button" onClick={() => render(style, true)}>
              Send crop to {style.destination} for preview
            </button>
          ) : (
            <button type="button" onClick={() => render(style, false)}>
              Preview locally
            </button>
          )}
          {result && (
            <button type="button" onClick={() => onApprove(result, style.id)}>
              Approve avatar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              clear();
              setSource(undefined);
            }}
          >
            Remove photo
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
