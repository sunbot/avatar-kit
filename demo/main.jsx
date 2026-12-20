import React from "react";
import { createRoot } from "react-dom/client";
import { defaults, bridge } from "@sunbot/avatar-kit";
import { AvatarPicker } from "@sunbot/avatar-kit/react";

const echo = bridge({
  id: "mock",
  label: "Mock • original crop",
  destination: "local echo server",
  path: "/api/avatar",
  token: async () => "demo-only",
});
function download(blob, id) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = id + ".png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
createRoot(document.getElementById("root")).render(
  <AvatarPicker renderers={[...defaults, echo]} onApprove={download} />,
);
