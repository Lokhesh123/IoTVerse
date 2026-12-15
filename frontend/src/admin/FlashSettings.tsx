import { useState } from "react";
import { Save, Cpu } from "lucide-react";
import { api, type Catalog } from "../school/api";
import { flashPolicy, type Flash } from "../school/config";

const BOARDS: [keyof Flash, string, string][] = [
  [
    "uno",
    "Arduino Uno R3",
    "Web Serial · Arduino bootloader (STK500) · seconds",
  ],
  ["nano", "Arduino Nano", "Web Serial · new 115200 or old 57600 bootloader"],
  [
    "esp32",
    "ESP32 family",
    "Web Serial · esptool · native build takes minutes",
  ],
  [
    "r4",
    "Arduino UNO R4 and Nano R4",
    "WebUSB DFU for Minima and Nano R4 · UNO R4 WiFi gets a .bin download",
  ],
];

// How students upload to physical boards from the simulator's Upload dialog.
export function FlashSettings({
  catalog,
  saved,
}: {
  catalog: Catalog;
  saved: () => Promise<void>;
}) {
  const [f, set] = useState<Flash>(flashPolicy(catalog.settings));
  const [note, say] = useState("");
  const patch = (p: Partial<Flash>) => set((x) => ({ ...x, ...p }));
  return (
    <div className="adminPanel">
      <article>
        <h3>Boards students may flash</h3>
        <p>
          Uploads run in the student's browser (Chrome or Edge) straight to a
          board on their USB port; nothing is installed on their computer.
        </p>
        {BOARDS.map(([k, name, how]) => (
          <label className="admSwitch" key={k}>
            <input
              type="checkbox"
              checked={!!f[k]}
              onChange={(e) => patch({ [k]: e.target.checked })}
            />
            <span>
              <strong>{name}</strong>
              <small>{how}</small>
            </span>
          </label>
        ))}
      </article>
      <article>
        <h3>Upload options</h3>
        <label className="admField">
          Nano bootloader
          <select
            value={f.nanoBootloader}
            onChange={(e) =>
              patch({
                nanoBootloader: e.target.value as Flash["nanoBootloader"],
              })
            }
          >
            <option value="auto">Try new, then old (recommended)</option>
            <option value="new">New bootloader, 115200 baud</option>
            <option value="old">
              Old bootloader, 57600 baud (most clones)
            </option>
          </select>
        </label>
        <label className="admField">
          ESP32 upload speed
          <select
            value={f.espBaud}
            onChange={(e) => patch({ espBaud: +e.target.value })}
          >
            {[115200, 230400, 460800, 921600].map((b) => (
              <option key={b} value={b}>
                {b} baud{b === 460800 ? " (default)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="admSwitch">
          <input
            type="checkbox"
            checked={f.espErase}
            onChange={(e) => patch({ espErase: e.target.checked })}
          />
          <span>
            <strong>Erase all ESP32 flash before writing</strong>
            <small>
              Clears saved Wi-Fi credentials and preferences; slower.
            </small>
          </span>
        </label>
      </article>
      <article>
        <h3>
          <Cpu /> Burn bootloader
        </h3>
        <p>
          Restores the Arduino bootloader and fuses on an ATmega328P using a
          second Uno running ArduinoISP. A wrong wire or target can leave a chip
          that only an ISP programmer can recover, so this is limited to
          administrators by default.
        </p>
        <label className="admField">
          Who can burn bootloaders
          <select
            value={f.burn}
            onChange={(e) => patch({ burn: e.target.value as Flash["burn"] })}
          >
            <option value="admins">Administrators only</option>
            <option value="everyone">Everyone</option>
            <option value="nobody">Nobody</option>
          </select>
        </label>
        <small>
          The option appears in the simulator under Upload for Uno and Nano
          projects.
        </small>
      </article>
      <div className="row admActions">
        <button
          className="primary"
          onClick={async () => {
            try {
              await api("admin/flash", f);
              await saved();
              say(
                "Saved. Students get the new options the next time they open the lab.",
              );
            } catch (e) {
              say((e as Error).message);
            }
          }}
        >
          <Save /> Save flashing settings
        </button>
      </div>
      {note && <div role="status">{note}</div>}
    </div>
  );
}
