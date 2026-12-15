// ESP32 family through Espressif's esptool-js: the ROM bootloader is reached
// with the usual DTR/RTS reset dance, then the merged image (bootloader,
// partition table and app, already at their offsets) is written from 0x0.
import { ESPLoader, Transport } from "esptool-js";
import type { Progress } from "./stk500";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export async function espFlash(
  port: SerialPort,
  image: Uint8Array,
  opts: { chip: string; baud: number; erase: boolean },
  progress?: Progress,
  log: (s: string) => void = () => {},
) {
  const transport = new Transport(port, false);
  const terminal = {
    clean() {},
    writeLine: log,
    write: (s: string) => s.trim() && log(s.trim()),
  };
  try {
    const loader = new ESPLoader({
      transport,
      baudrate: opts.baud,
      romBaudrate: 115200,
      terminal,
    });
    const found = await loader.main();
    log("Connected to " + found);
    if (
      !norm(found).startsWith(norm(opts.chip)) ||
      (norm(opts.chip) === "esp32" && norm(found) !== "esp32")
    )
      throw Error(
        `This firmware is built for ${opts.chip}, but the board is ${found}. Select the matching board in the simulator.`,
      );
    // esptool-js 0.5 takes the image as a binary string.
    let data = "";
    for (let i = 0; i < image.length; i += 0x8000)
      data += String.fromCharCode(...image.subarray(i, i + 0x8000));
    await loader.writeFlash({
      fileArray: [{ data, address: 0 }],
      flashSize: "keep",
      flashMode: "keep",
      flashFreq: "keep",
      eraseAll: opts.erase,
      compress: true,
      reportProgress: (_i, written, total) =>
        progress?.("Writing", written, total),
    });
    await loader.after("hard_reset");
    log("Done. The board restarted into the new sketch.");
  } finally {
    await transport.disconnect().catch(() => {});
  }
}
