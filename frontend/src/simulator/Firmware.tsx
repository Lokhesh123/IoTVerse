import { useState } from "react";
import { source, type Project } from "../model";
import { boards, type BoardKey } from "./boards";
export function Firmware({
  k,
  p,
  show,
}: {
  k: BoardKey;
  p: Project;
  show: (s: string) => void;
}) {
  const [busy, set] = useState(false);
  const b = boards[k],
    fqbn = (b.renesas ? "arduino:renesas_uno:" : "esp32:esp32:") + b.id;
  if (!b.native)
    return (
      <span title="No compatible toolchain for this board in ESP32 core 3.3.12">
        Canvas only
      </span>
    );
  async function build(preview = false) {
    set(true);
    show(
      "Building native firmware for " +
        fqbn +
        "… This may take several minutes.",
    );
    try {
      const response = await fetch(
        "/api/compile?board=" +
          encodeURIComponent(fqbn) +
          "&preview=" +
          preview,
        {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: source(p),
        },
      );
      if (!response.headers.get("content-type")?.includes("json"))
        throw Error("Compiler HTTP " + response.status);
      const result = await response.json();
      if (!response.ok) throw Error(result.diagnostics);
      if (preview) {
        show(
          "Native UART · " +
            fqbn +
            " · 15 second preview\n" +
            result.hex +
            "\n" +
            result.diagnostics,
        );
        return;
      }
      const bytes = Uint8Array.from(atob(result.hex), (c) => c.charCodeAt(0));
      if (bytes[0] !== 80 || bytes[1] !== 75)
        throw Error("Missing firmware archive");
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/zip" }),
      );
      const link = document.createElement("a");
      link.download = b.id + "-firmware.zip";
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      show(
        "Native firmware built for " +
          fqbn +
          " · " +
          link.download +
          "\n" +
          result.diagnostics,
      );
    } catch (e) {
      show("Native build failed for " + fqbn + "\n" + String(e));
    } finally {
      set(false);
    }
  }
  return (
    <>
      <button
        disabled={busy}
        title={"Build and download native firmware for " + fqbn}
        onClick={() => build()}
      >
        {busy ? "Building…" : "Firmware ZIP"}
      </button>
      {["esp32", "esp32s3", "esp32c3"].includes(b.id) && (
        <button
          disabled={busy}
          title="Build and boot native firmware in QEMU for 15 seconds"
          onClick={() => build(true)}
        >
          Native UART
        </button>
      )}
    </>
  );
}
