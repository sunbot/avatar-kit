import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

// Loopback development fixture only. Echo the crop without saving it.
export function mock() {
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    function end(status) {
      res.writeHead(status);
      res.end();
    }
    if (req.url != "/api/avatar" || req.method !== "POST") return end(404);
    if (req.headers.authorization !== "Bearer demo-only") return end(401);
    if (req.headers["content-type"] !== "image/png") return end(415);
    const chunks = [];
    let size = 0;
    try {
      for await (const part of req) {
        size += part.length;
        if (size > 2097152) return end(413);
        chunks.push(part);
      }
      const crop = Buffer.concat(chunks);
      if (
        crop.length < 24 ||
        crop.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
        crop.readUInt32BE(16) !== 512 ||
        crop.readUInt32BE(20) !== 512
      )
        return end(400);
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(crop);
    } catch {
      end(400);
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  mock().listen(8787, "127.0.0.1", () =>
    console.log("Echo ready on loopback port 8787"),
  );
