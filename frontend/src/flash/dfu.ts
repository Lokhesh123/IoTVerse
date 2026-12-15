// USB DFU 1.1 download over WebUSB, as dfu-util does for the Arduino R4
// Minima and Nano R4 (TinyUSB DFU in the Arduino bootloader, plain DFU, no
// DfuSe address commands). The board must be in its bootloader: double-tap
// RESET so the LED fades in and out.
import { sleep } from "./link";
import type { Progress } from "./stk500";

export const DFU_IDS = [
  { vendorId: 0x2341, productId: 0x0369 }, // UNO R4 Minima bootloader
  { vendorId: 0x2341, productId: 0x0374 }, // Nano R4 bootloader
];
const DNLOAD = 1,
  GETSTATUS = 3,
  CLRSTATUS = 4,
  ABORT = 6;
const ERROR = 10,
  DNBUSY = 4,
  DNLOAD_IDLE = 5,
  IDLE = 2;

// The subset of USBDevice this file uses, so tests can pass a fake.
export type Usb = Pick<
  USBDevice,
  | "open"
  | "close"
  | "configuration"
  | "selectConfiguration"
  | "claimInterface"
  | "selectAlternateInterface"
  | "controlTransferIn"
  | "controlTransferOut"
  | "reset"
  | "releaseInterface"
>;

export function transferSize(config: DataView) {
  // Walk the configuration descriptor for the DFU functional descriptor.
  for (let at = 0; at + 1 < config.byteLength;) {
    const len = config.getUint8(at),
      type = config.getUint8(at + 1);
    if (!len) break;
    if (type === 0x21 && len >= 7) return config.getUint16(at + 5, true);
    at += len;
  }
  return 64;
}

export async function dfuDownload(
  dev: Usb,
  firmware: Uint8Array,
  progress?: Progress,
  log: (s: string) => void = () => {},
) {
  await dev.open();
  if (!dev.configuration) await dev.selectConfiguration(1);
  const intf = dev.configuration!.interfaces.find((i) =>
    i.alternates.some(
      (a) => a.interfaceClass === 0xfe && a.interfaceSubclass === 0x01,
    ),
  );
  if (!intf)
    throw Error(
      "This device has no DFU interface. Double-tap RESET to enter the bootloader.",
    );
  const n = intf.interfaceNumber;
  await dev.claimInterface(n);
  await dev.selectAlternateInterface(n, 0);
  const ctl = {
    requestType: "class",
    recipient: "interface",
    index: n,
  } as const;
  const status = async () => {
    const r = await dev.controlTransferIn(
      { ...ctl, request: GETSTATUS, value: 0 },
      6,
    );
    const d = r.data!;
    return {
      status: d.getUint8(0),
      poll: d.getUint8(1) | (d.getUint8(2) << 8) | (d.getUint8(3) << 16),
      state: d.getUint8(4),
    };
  };
  const settle = async () => {
    for (;;) {
      const s = await status();
      if (s.state === DNBUSY) {
        await sleep(Math.max(s.poll, 1));
        continue;
      }
      if (s.status !== 0 || s.state === ERROR)
        throw Error(`DFU error, status ${s.status} state ${s.state}.`);
      return s;
    }
  };
  // Leave any previous half-finished session.
  const first = await status();
  if (first.state === ERROR)
    await dev.controlTransferOut({ ...ctl, request: CLRSTATUS, value: 0 });
  else if (first.state !== IDLE)
    await dev.controlTransferOut({ ...ctl, request: ABORT, value: 0 });

  const head = await dev.controlTransferIn(
    {
      requestType: "standard",
      recipient: "device",
      request: 6,
      value: 0x0200,
      index: 0,
    },
    9,
  );
  const total = head.data!.getUint16(2, true);
  const full = await dev.controlTransferIn(
    {
      requestType: "standard",
      recipient: "device",
      request: 6,
      value: 0x0200,
      index: 0,
    },
    total,
  );
  const size = transferSize(full.data!);
  log(`DFU interface ${n}, ${size}-byte blocks.`);
  const blocks = Math.ceil(firmware.length / size);
  for (let b = 0; b < blocks; b++) {
    const out = await dev.controlTransferOut(
      { ...ctl, request: DNLOAD, value: b },
      firmware.slice(b * size, (b + 1) * size) as Uint8Array<ArrayBuffer>,
    );
    if (out.status !== "ok") throw Error("USB transfer stalled.");
    const s = await settle();
    if (s.state !== DNLOAD_IDLE)
      throw Error(`Unexpected DFU state ${s.state} after block ${b}.`);
    progress?.("Writing", b + 1, blocks);
  }
  // A zero-length block ends the download; the bootloader then manifests and
  // usually resets itself, which may drop the USB connection.
  await dev.controlTransferOut(
    { ...ctl, request: DNLOAD, value: blocks },
    new Uint8Array(),
  );
  try {
    await settle();
    await dev.releaseInterface(n);
    await dev.reset();
  } catch {
    /* the board left the bus to start the sketch */
  }
  try {
    await dev.close();
  } catch {
    /* gone */
  }
  log(`Wrote ${firmware.length} bytes.`);
}
