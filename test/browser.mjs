import { chromium } from "playwright-core";
import { createServer } from "vite";
import { mock } from "../server/mock.mjs";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.argv[2] || "demo");
const server = mock().listen(8787, "127.0.0.1");
await once(server, "listening");
const received = [];
server.on("request", (req) => {
  if (req.headers.authorization) {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => received.push(Buffer.concat(chunks)));
  }
});
let vite, browser;
try {
  assert.equal(
    (await fetch("http://127.0.0.1:8787/api/avatar", { method: "POST" }))
      .status,
    401,
  );
  vite = await createServer({
    root,
    server: { host: "127.0.0.1", port: 5182, strictPort: true },
  });
  await vite.listen();
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => console.error(e));
  const posts = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r);
  });
  await page.goto("http://127.0.0.1:5182/");
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 640;
    const ctx = c.getContext("2d");
    for (let i = 0; i < 800; i += 13) {
      ctx.fillStyle = "hsl(" + i + " 70% 50%)";
      ctx.fillRect(i, 0, 13, 640);
    }
    return c.toDataURL().split(",")[1];
  });
  const buffer = Buffer.from(data, "base64");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer });
  await page.getByRole("slider", { name: "Zoom" }).press("End");
  await page.getByRole("slider", { name: "Horizontal" }).press("Home");
  const approve = page.getByText("Approve avatar");
  const results = [];
  for (const id of ["arcade", "comic", "mock"]) {
    await page.locator("select").selectOption(id);
    assert.equal(await approve.count(), 0);
    assert.equal(posts.length, 0);
    await page
      .getByText(id === "mock" ? /Send crop/ : /Preview locally/)
      .click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      approve.click(),
    ]);
    assert.equal(download.suggestedFilename(), id + ".png");
    const bytes = await readFile(await download.path());
    assert.equal(bytes.readUInt32BE(16), 512);
    assert.equal(bytes.readUInt32BE(20), 512);
    results.push(bytes.toString("base64"));
    console.log(id, bytes.length);
  }
  assert.equal(new Set(results).size, 3);
  assert.equal(posts.length, 1);
  assert.equal(received[0].readUInt32BE(16), 512);
  await page.getByText("Remove photo").click();
  assert.equal(await approve.count(), 0);
} finally {
  await browser?.close();
  await vite?.close();
  server.close();
}
