import { useEffect, useRef, useState } from "react";
import {
  Usb,
  X,
  Hammer,
  PlugZap,
  Download,
  CheckCircle2,
  AlertTriangle,
  Cpu,
} from "lucide-react";
import { source, type Project } from "../model";
import { boards, extended } from "../simulator/boards";
import { useConfig, flashPolicy } from "../school/config";
import { api, type Me } from "../school/api";
import { parseHex, type Image } from "./hex";
import { SerialLink, Timeout } from "./link";
import { upload, burnBootloader } from "./stk500";
import { espFlash } from "./esp";
import { dfuDownload, DFU_IDS } from "./dfu";
import { unzip } from "./zip";
import "./flash.css";

type Target =
  | { kind: "avr"; board: "uno" | "nano"; name: string }
  | { kind: "esp"; fqbn: string; chip: string; name: string }
  | { kind: "dfu"; fqbn: string; name: string }
  | { kind: "bossa"; fqbn: string; name: string }
  | { kind: "none"; name: string; why: string };

// What the board on the canvas can be flashed with, and whether the
// administrator allows it.
export function target(board: string): Target {
  const policy = flashPolicy(useConfig.getState().settings);
  if (board === "uno" || board === "nano") {
    const name = board === "uno" ? "Arduino Uno R3" : "Arduino Nano";
    return policy[board]
      ? { kind: "avr", board, name }
      : {
          kind: "none",
          name,
          why: "Your administrator has turned off flashing for this board.",
        };
  }
  if (!extended(board))
    return {
      kind: "none",
      name: "No board",
      why: "Add a board to the canvas first.",
    };
  const b = boards[board];
  if (!b.native)
    return {
      kind: "none",
      name: b.name,
      why: "This board is simulated only; there is no real toolchain for it.",
    };
  if (b.renesas) {
    if (!policy.r4)
      return {
        kind: "none",
        name: b.name,
        why: "Your administrator has turned off flashing for R4 boards.",
      };
    const fqbn = "arduino:renesas_uno:" + b.id;
    return b.id === "unor4wifi"
      ? { kind: "bossa", fqbn, name: b.name }
      : { kind: "dfu", fqbn, name: b.name };
  }
  if (!policy.esp32)
    return {
      kind: "none",
      name: b.name,
      why: "Your administrator has turned off flashing for ESP32 boards.",
    };
  return {
    kind: "esp",
    fqbn: "esp32:esp32:" + b.id,
    chip: b.chip,
    name: b.name,
  };
}

type Built = { hex?: Image; bin?: Uint8Array; file?: string };
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function Flash({
  p,
  board,
  close,
}: {
  p: Project;
  board: string;
  close: () => void;
}) {
  const t = target(board);
  const policy = flashPolicy(useConfig((s) => s.settings));
  const [built, setBuilt] = useState<Built>();
  const [stage, setStage] = useState<
    "idle" | "building" | "built" | "writing" | "done" | "failed"
  >("idle");
  const [bar, setBar] = useState<{
    label: string;
    done: number;
    total: number;
  }>();
  const [log, setLog] = useState<string[]>([]);
  const [nano, setNano] = useState(policy.nanoBootloader);
  const [admin, setAdmin] = useState(false);
  const [burnFor, setBurnFor] = useState<"uno" | "nano" | "nanoold">(
    board === "nano" ? "nano" : "uno",
  );
  const abort = useRef<AbortController | null>(null);
  const say = (s: string) => setLog((l) => [...l.slice(-200), s]);
  const progress = (label: string, done: number, total: number) =>
    setBar({ label, done, total });
  const serial = SerialLink.supported(),
    usb = typeof navigator !== "undefined" && "usb" in navigator;

  useEffect(() => {
    if (policy.burn === "admins" && sessionStorage.getItem("iv.token"))
      api<Me>("me").then(
        (me) => setAdmin(me.user.authority === "ADMIN"),
        () => {},
      );
    return () => abort.current?.abort();
  }, []);
  const canBurn =
    t.kind === "avr" &&
    (policy.burn === "everyone" || (policy.burn === "admins" && admin));

  async function build() {
    if (t.kind === "none") return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setStage("building");
    setBar(undefined);
    setLog([]);
    const fqbn = t.kind === "avr" ? t.board : t.fqbn;
    say(
      `Building for ${t.name}${t.kind === "avr" ? "" : " with the native toolchain. This can take a few minutes"}…`,
    );
    try {
      let r: Response;
      for (let i = 0; ; i++) {
        r = await fetch("/api/compile?board=" + encodeURIComponent(fqbn), {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: source(p),
          signal: ctrl.signal,
        });
        if (r.status !== 429 || i > 30) break;
        say("Compiler busy, waiting for a slot…");
        await new Promise((ok) => setTimeout(ok, 2000));
      }
      const result = await r
        .json()
        .catch(() => ({ hex: "", diagnostics: "Compiler HTTP " + r.status }));
      if (!r.ok || !result.hex)
        throw Error(result.diagnostics || "Build failed.");
      if (t.kind === "avr") {
        const hex = parseHex(result.hex);
        setBuilt({ hex });
        say(`Built ${hex.end} bytes of program.`);
      } else {
        const files = await unzip(b64(result.hex));
        const name =
          t.kind === "esp" ? "sketch.ino.merged.bin" : "sketch.ino.bin";
        const bin = files[name];
        if (!bin)
          throw Error(
            "The build produced no " +
              name +
              ". Files: " +
              Object.keys(files).join(", "),
          );
        setBuilt({ bin, file: name });
        say(`Built ${name}, ${(bin.length / 1024).toFixed(1)} KiB.`);
      }
      setStage("built");
    } catch (e) {
      if (ctrl.signal.aborted) return;
      say(String((e as Error).message ?? e));
      setStage("failed");
    }
  }

  async function write() {
    if (!built) return;
    setStage("writing");
    setBar(undefined);
    try {
      if (t.kind === "avr") {
        const port = await navigator.serial.requestPort({});
        const bauds =
          t.board === "uno" || nano === "new"
            ? [115200]
            : nano === "old"
              ? [57600]
              : [115200, 57600];
        for (const [i, baud] of bauds.entries()) {
          const link = new SerialLink(port);
          await link.open(baud);
          try {
            say(`Resetting into the bootloader at ${baud} baud…`);
            await upload(link, built.hex!, progress, say);
            break;
          } catch (e) {
            if (!(e instanceof Timeout) || i === bauds.length - 1) throw e;
            say("No answer. Trying the old Nano bootloader…");
          } finally {
            await link.close();
          }
        }
      } else if (t.kind === "esp") {
        const port = await navigator.serial.requestPort({});
        say(
          "Hold BOOT if the board does not connect, then release it once writing starts.",
        );
        await espFlash(
          port,
          built.bin!,
          { chip: t.chip, baud: policy.espBaud, erase: policy.espErase },
          progress,
          say,
        );
      } else if (t.kind === "dfu") {
        const dev = await navigator.usb.requestDevice({ filters: DFU_IDS });
        await dfuDownload(dev, built.bin!, progress, say);
      }
      setStage("done");
      say("Upload complete.");
    } catch (e) {
      const m = (e as Error).message ?? String(e);
      say(
        /No port selected|No device selected/i.test(m)
          ? "No port was chosen."
          : m,
      );
      setStage("failed");
    }
  }

  async function burn() {
    setStage("writing");
    setBar(undefined);
    setLog([]);
    try {
      const boot = await fetch("/api/bootloader?board=" + burnFor).then((r) =>
        r.ok ? r.json() : Promise.reject(Error("Bootloader unavailable.")),
      );
      const port = await navigator.serial.requestPort({});
      const link = new SerialLink(port);
      await link.open(19200);
      try {
        await burnBootloader(link, parseHex(boot.hex), boot, progress, say);
      } finally {
        await link.close();
      }
      setStage("done");
      say(
        "Bootloader burned. Upload sketches to the target over its own USB port now.",
      );
    } catch (e) {
      say((e as Error).message ?? String(e));
      setStage("failed");
    }
  }

  const busy = stage === "building" || stage === "writing";
  const percent = bar
    ? Math.round((100 * bar.done) / Math.max(1, bar.total))
    : 0;
  const needs =
    t.kind === "dfu"
      ? usb
      : t.kind === "none" || t.kind === "bossa"
        ? true
        : serial;
  return (
    <div
      className="flashBack"
      role="dialog"
      aria-modal="true"
      aria-label="Upload to board"
      onClick={(e) => e.target === e.currentTarget && !busy && close()}
    >
      <div className="flash">
        <div className="fhead">
          <Usb />
          <div>
            <h3>Upload to a real board</h3>
            <small>{t.name}</small>
          </div>
          <button aria-label="Close" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {t.kind === "none" ? (
          <p className="fnote">
            <AlertTriangle /> {t.why}
          </p>
        ) : !needs ? (
          <p className="fnote">
            <AlertTriangle /> This browser cannot reach USB devices. Use Chrome
            or Edge on a desktop, on this site's http://127.0.0.1 or https
            address.
          </p>
        ) : (
          <>
            <ol className="fsteps">
              <li className={built ? "ok" : stage === "building" ? "now" : ""}>
                <Hammer /> Build
              </li>
              <li
                className={
                  stage === "writing" ? "now" : stage === "done" ? "ok" : ""
                }
              >
                <PlugZap /> Connect
              </li>
              <li className={stage === "done" ? "ok" : ""}>
                <CheckCircle2 /> Done
              </li>
            </ol>
            <div className="fhelp">
              {t.kind === "avr" &&
                "Plug the board in with USB. Close the Arduino IDE Serial Monitor or any other program using the port."}
              {t.kind === "esp" &&
                "Plug the board in with USB. Most dev boards reset into the bootloader automatically; otherwise hold BOOT, tap EN or RESET, then release BOOT."}
              {t.kind === "dfu" &&
                "Double-tap RESET on the board so the LED fades in and out. The bootloader then appears as a USB device to choose."}
              {t.kind === "bossa" &&
                "The UNO R4 WiFi uploads through its ESP32-S3 bridge with Arduino's bossac, which browsers cannot drive yet. Build, then download the .bin and run the command below."}
            </div>
            {t.kind === "avr" && t.board === "nano" && (
              <label className="frow">
                Bootloader
                <select
                  value={nano}
                  onChange={(e) => setNano(e.target.value as typeof nano)}
                  disabled={busy}
                >
                  <option value="auto">Try new, then old</option>
                  <option value="new">ATmega328P (new, 115200)</option>
                  <option value="old">
                    ATmega328P (old bootloader, 57600)
                  </option>
                </select>
              </label>
            )}
            <div className="row factions">
              <button
                className={built ? "" : "primary"}
                disabled={busy}
                onClick={build}
              >
                <Hammer /> {built ? "Rebuild" : "Build firmware"}
              </button>
              {t.kind === "bossa" ? (
                built?.bin && (
                  <a
                    className="primary"
                    download={"sketch.ino.bin"}
                    href={URL.createObjectURL(
                      new Blob([built.bin.slice() as Uint8Array<ArrayBuffer>]),
                    )}
                  >
                    <Download /> Download .bin
                  </a>
                )
              ) : (
                <button
                  className={built ? "primary" : ""}
                  disabled={!built || busy}
                  onClick={write}
                >
                  <PlugZap />{" "}
                  {t.kind === "dfu"
                    ? "Choose device and upload"
                    : "Choose port and upload"}
                </button>
              )}
            </div>
            {t.kind === "bossa" && (
              <pre className="fcode">
                bossac -d --port=COM5 -U -e -w sketch.ino.bin -R
              </pre>
            )}
          </>
        )}
        {bar && (
          <div className="fbar">
            <span>
              {bar.label} · {percent}%
            </span>
            <progress value={percent} max={100} />
          </div>
        )}
        {log.length > 0 && (
          <pre className={"flog " + stage}>{log.join("\n")}</pre>
        )}
        {canBurn && (
          <details className="fburn">
            <summary>
              <Cpu /> Burn bootloader with Arduino as ISP
            </summary>
            <p>
              Use a second Uno running File → Examples → ArduinoISP as the
              programmer. Wire programmer D13→target D13 (SCK), D12→D12 (MISO),
              D11→D11 (MOSI), D10→target RESET, and 5V and GND. Choose the
              programmer's port. This erases the target and sets its fuses.
            </p>
            <label className="frow">
              Target
              <select
                value={burnFor}
                onChange={(e) => setBurnFor(e.target.value as typeof burnFor)}
                disabled={busy}
              >
                <option value="uno">Uno R3 (optiboot)</option>
                <option value="nano">Nano (new bootloader)</option>
                <option value="nanoold">Nano (old bootloader)</option>
              </select>
            </label>
            <button
              className="danger"
              disabled={busy || !serial}
              onClick={burn}
            >
              <Cpu /> Choose programmer and burn
            </button>
          </details>
        )}
      </div>
    </div>
  );
}
