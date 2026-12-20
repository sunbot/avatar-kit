# Avatar Kit · 0.1

A TypeScript renderer contract and an optional React picker. The consuming app owns identity, permissions, moderation and storage. No shared account, telemetry or photo persistence in the kit.

## Try it

Use Node 24, npm 11 and a modern browser with Canvas and createImageBitmap.

```sh
git clone --branch avatar-kit-v0.1 https://github.com/sunbot/avatar-kit.git
cd avatar-kit
git rev-parse HEAD
npm ci
npm run dev
```

Open the loopback URL printed by Vite. Choose a JPEG, PNG or WebP (up to 12 MiB and 32 MP). Mobile browsers may offer the camera in the file chooser. Zoom in to pan both axes. Preview locally, then approve to download a 512 × 512 PNG. Remove photo releases the working bitmap. Selecting another file resets the crop.

- **Arcade** downsamples and limits the palette. **Comic Ink** draws dark luminance edges over posterized colors. Both work entirely in the browser. The dev server only serves the demo.
- **Mock** requires `npm run mock` in a second terminal. The explicit send button posts the crop through Vite to a loopback echo on port 8787. Use synthetic images. The public demo bearer is a test fixture and provides no production security.
- No model runs by default. No fallback uploads on error. Cancel stops the client waiting and cannot recall bytes already sent.

## Install in an app

Record the reviewed Git SHA above and check out that SHA for repeat builds. From the checkout run `npm ci && npm pack`. In your React 18+ app run the following with the actual path.

```sh
npm install ../avatar-kit/sunbot-avatar-kit-0.1.0.tgz
```

This private ESM package includes compiled JS and declarations. Build before installation using the pack step. No registry publication. React is optional for core users.

```tsx
import { AvatarPicker } from "@sunbot/avatar-kit/react"

export function Profile({save}: {save: (png: Blob) => void}) {
  return <AvatarPicker onApprove={(png, styleId) => save(png)} />
}
```

Only approval invokes save. Implement it in your app, with authorization and validation before persistence. Style the semantic controls in your own stylesheet. See [the demo](demo/main.jsx) for a download handler.

## Add renderers

Pass a stable list of trusted renderers with unique IDs. Each receives a fresh square PNG Blob stripped of source metadata, a cancellation signal and per-preview upload permission. Return a square PNG Blob. The picker normalizes to 512 px on white. Local plugins must never transmit. The interface doesn't sandbox third-party code.

```ts
import { defaults, bridge, type Renderer } from "@sunbot/avatar-kit"

export function styles(getAppToken: () => Promise<string>, custom: Renderer) {
  return [...defaults, custom, bridge({
    id: "portrait", label: "Illustration",
    destination: "our app and OpenAI",
    path: "/api/avatar", token: getAppToken
  })]
}
```

Use `<AvatarPicker renderers={stylesList} onApprove={save} />`. For another backend, register a separate path, ID and accurate recipient label. The picker shows that label on a single-use send action. Core-only callers must obtain informed permission themselves before passing allowUpload=true. Treat the crop as sensitive. Preview already sends it, even if the user never approves.

### App bridge contract

POST raw 512 × 512 image/png to a same-origin route with an app-issued short-lived bearer token. Cookies are omitted and redirects rejected. Respond 200 image/png with a square PNG up to 8 MiB and Cache-Control no-store. Return a non-2xx on failure. The [mock](server/mock.mjs) checks basic headers and dimensions only.

On the app server verify the token and user's permission before reading the body. Enforce byte, decoded pixel and rate limits, decode and re-encode the PNG, apply moderation and cost controls, and bound provider responses before returning them. Use HTTPS in production. Disable body logging, review provider retention and permissions, and keep provider credentials out of frontend builds. Map each route to a fixed server function. Never accept arbitrary upstream URLs from clients.

### Optional server examples

Copy [providers.mjs](server/providers.mjs) into your Node server. After the checks above, call one function with the validated crop Buffer and send back the validated result.

```js
// Pick one per route. Instantiate hosted only on servers configured for it.
import { home, hosted } from "./providers.mjs"
const edit = hosted({key: process.env.OPENAI_API_KEY, model: process.env.IMAGE_EDIT_MODEL})
// const output = await edit(crop)
// const output = await home(crop)
```

- Hosted calls [OpenAI image edits](https://developers.openai.com/api/reference/resources/images/methods/edit) using multipart input. Choose an available GPT Image edit model supporting square PNG and base64 output. Live use may incur charges.
- For a home setup run an existing AUTOMATIC1111 WebUI with a licensed checkpoint and `--api` on loopback, alongside your app server. Keep sharing and public listening disabled. Check its local /docs for [img2img](https://github.com/AUTOMATIC1111/stable-diffusion-webui/blob/master/test/test_img2img.py), select PNG output and disable saving and logging in the service and extensions. The example uses port 7860, 20 steps and 0.48 denoising. Test with synthetic input first. A cloud server's loopback cannot reach your home computer.
- Substitute your own async Buffer → PNG Buffer function for either adapter. A generator may ignore the crop. For prompt-only generation without any upload, invoke it directly from your own UI. Training data rights, weights, GPU scheduling and safety evaluation belong with the model service. Small deterministic pixel operations fit the browser and require no model lifecycle.

## Verify

`npm test` builds and tests consent and mocked provider contracts. With dev servers stopped, run `CHROMIUM=/path/to/chromium npm run smoke` after building. It starts Vite and the mock, synthesizes a striped image and exercises the picker and downloads in a narrow Chromium viewport. To test the packed install, copy the demo files into an otherwise clean consumer directory, install the tarball, React and react-dom there, then run `npm run smoke -- /absolute/path/to/consumer` from this checkout with CHROMIUM set. No real model, camera or credential is needed.
