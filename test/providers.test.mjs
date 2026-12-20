import { test } from "node:test";
import assert from "node:assert/strict";
import { home, hosted } from "../server/providers.mjs";
import { bridge } from "../dist/index.js";
const input = Buffer.from("synthetic");
test("hosted multipart edit", async () => {
  const edit = hosted({
    key: "fixture",
    model: "example",
    request: async (url, { body, headers, method }) => {
      assert.equal(url, "https://api.openai.com/v1/images/edits");
      assert.equal(method, "POST");
      assert.equal(headers.Authorization, "Bearer fixture");
      assert.equal(body.get("model"), "example");
      assert.equal(body.get("output_format"), "png");
      assert.equal(await body.get("image").text(), "synthetic");
      return Response.json({ data: [{ b64_json: "YWJj" }] });
    },
  });
  assert.equal((await edit(input)).toString(), "abc");
});
test("loopback img2img", async () => {
  const output = await home(input, async (url, { body }) => {
    assert.equal(url, "http://127.0.0.1:7860/sdapi/v1/img2img");
    assert.deepEqual(JSON.parse(body).init_images, [input.toString("base64")]);
    return Response.json({ images: ["YWJj"] });
  });
  assert.equal(output.toString(), "abc");
});
test("consent precedes credentials", async () => {
  const r = bridge({ destination: "test", token: () => assert.fail() });
  await assert.rejects(r.render({ allowUpload: false }), /permission/);
});
