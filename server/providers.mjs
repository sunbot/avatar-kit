// Server only. Inject fetch for contract tests.
const prompt = "Create a square colorful illustrated game portrait, no text.";
export function hosted({ key, model, request = fetch }) {
  if (!key || !model)
    throw Error("Configure hosted credentials and edit model");
  return async (crop) => {
    const body = new FormData();
    body.set("model", model);
    body.set("image", new Blob([crop], { type: "image/png" }), "crop.png");
    body.set("prompt", prompt);
    body.set("size", "1024x1024");
    body.set("output_format", "png");
    const res = await request("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw Error("Hosted edit failed");
    return Buffer.from((await res.json()).data[0].b64_json, "base64");
  };
}
export async function home(crop, request = fetch) {
  const res = await request("http://127.0.0.1:7860/sdapi/v1/img2img", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify({
      init_images: [crop.toString("base64")],
      prompt,
      width: 512,
      height: 512,
      steps: 20,
      denoising_strength: 0.48,
      save_images: false,
      do_not_save_samples: true,
      do_not_save_grid: true,
    }),
  });
  if (!res.ok) throw Error("Local model failed");
  return Buffer.from((await res.json()).images[0], "base64");
}
