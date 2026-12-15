import { useEffect, useState } from "react";
import {
  Search,
  Download,
  Upload,
  Trash2,
  Package,
  Loader2,
} from "lucide-react";
import { api } from "../school/api";
import { installedLibraries } from "../editor/SketchFiles";

type Installed = {
  name: string;
  version: string;
  author: string;
  sentence: string;
  includes: string[];
};
type Found = {
  name: string;
  version: string;
  author: string;
  sentence: string;
  architectures: string[];
};
// Shipped in the compiler image; listed so admins know not to add them.
const BUILTIN = [
  ["Wire, SPI, EEPROM, SoftwareSerial", "Arduino AVR core"],
  ["Servo 1.2.2", "Arduino"],
  ["Adafruit SSD1306 2.5.13", "Adafruit"],
  ["Adafruit GFX Library 1.11.11", "Adafruit"],
  ["IoTVerse", "This lab: MQTT over the ESP-01 bridge"],
];
async function failure(r: Response) {
  const t = await r.text();
  try {
    const j = JSON.parse(t);
    return j.message || j.error || t;
  } catch {
    return t || "HTTP " + r.status;
  }
}

// Libraries installed here are available to every compile: Uno and Nano
// builds, and native ESP32 and R4 firmware builds.
export function Libraries() {
  const [list, setList] = useState<Installed[]>();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[]>();
  const [busy, wait] = useState("");
  const [note, say] = useState("");
  const [log, setLog] = useState("");
  const reload = () =>
    api<Installed[]>("admin/libraries").then((l) => {
      setList(l);
      // Keep the sketch editor's Libraries menu in step.
      void installedLibraries(true);
    });
  useEffect(() => {
    reload().catch((e) => say(e.message));
  }, []);
  async function task(label: string, f: () => Promise<void>) {
    wait(label);
    say("");
    try {
      await f();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait("");
    }
  }
  // These routes return the compiler's own message on failure, which is more
  // useful than the generic text api() substitutes.
  async function post(route: string, body: unknown) {
    const r = await fetch("/api/school/admin/libraries/" + route, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + sessionStorage.getItem("iv.token"),
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Error(await failure(r));
    return r.json();
  }
  const installed = (name: string) => list?.find((l) => l.name === name);
  return (
    <div className="adminPanel admLibs">
      <article>
        <h3>Add from the Arduino Library Manager</h3>
        <p>
          Search the official index, then install. Dependencies install too.
          Students can #include the library in their next build.
        </p>
        <form
          className="admTools"
          onSubmit={(e) => {
            e.preventDefault();
            void task("search", async () =>
              setFound(await post("search", { query })),
            );
          }}
        >
          <input
            aria-label="Search libraries"
            placeholder="e.g. DHT sensor, OneWire, FastLED"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            minLength={2}
            maxLength={60}
            required
          />
          <button className="primary" disabled={!!busy}>
            {busy === "search" ? <Loader2 className="spin" /> : <Search />}{" "}
            Search
          </button>
          <label className="admUpload">
            <Upload /> Upload .zip
            <input
              type="file"
              accept=".zip,application/zip"
              disabled={!!busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 8 << 20)
                  return say("Library zip files are limited to 8 MiB.");
                void task("upload", async () => {
                  const r = await fetch("/api/school/admin/libraries/upload", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/octet-stream",
                      Authorization:
                        "Bearer " + sessionStorage.getItem("iv.token"),
                    },
                    body: f,
                  });
                  if (!r.ok) throw Error(await failure(r));
                  setLog((await r.json()).log);
                  await reload();
                  say("Installed " + f.name + ".");
                });
              }}
            />
          </label>
        </form>
        {busy && busy !== "search" && (
          <p role="status">
            <Loader2 className="spin" />{" "}
            {busy === "upload"
              ? "Installing the uploaded library…"
              : "Installing " + busy + "… this takes a few seconds."}
          </p>
        )}
        {note && <div role="status">{note}</div>}
        {found && !found.length && <p>No libraries match “{query}”.</p>}
        {found?.map((l) => {
          const have = installed(l.name);
          return (
            <div className="admLine" key={l.name}>
              <div>
                <strong>
                  {l.name} <span className="ver">{l.version}</span>
                </strong>
                <small>
                  {l.author} · {l.sentence}
                  {l.architectures?.length && !l.architectures.includes("*")
                    ? " · for " + l.architectures.join(", ")
                    : ""}
                </small>
              </div>
              {have ? (
                <span className="admTag live">Installed {have.version}</span>
              ) : (
                <button
                  disabled={!!busy}
                  onClick={() =>
                    task(l.name, async () => {
                      const r = await post("install", {
                        name: l.name,
                        version: l.version,
                      });
                      setLog(r.log);
                      await reload();
                      say(`Installed ${l.name} ${l.version}.`);
                    })
                  }
                >
                  <Download /> Install
                </button>
              )}
            </div>
          );
        })}
        {log && (
          <details>
            <summary>Installer output</summary>
            <pre className="admLog">{log}</pre>
          </details>
        )}
      </article>
      <article>
        <h3>Installed by administrators · {list?.length ?? "…"}</h3>
        {list && !list.length && <p>None yet.</p>}
        {list?.map((l) => (
          <div className="admLine" key={l.name}>
            <Package />
            <div>
              <strong>
                {l.name} <span className="ver">{l.version}</span>
              </strong>
              <small>
                {l.author} · {l.sentence}
                {l.includes?.length
                  ? " · #include <" + l.includes[0] + ">"
                  : ""}
              </small>
            </div>
            <button
              className="danger"
              aria-label={"Remove " + l.name}
              disabled={!!busy}
              onClick={() => {
                if (
                  confirm(
                    `Remove ${l.name}? Sketches that include it stop compiling.`,
                  )
                )
                  void task(l.name, async () => {
                    await post("remove", { name: l.name });
                    await reload();
                    say("Removed " + l.name + ".");
                  });
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </article>
      <article>
        <h3>Built in</h3>
        {BUILTIN.map(([name, from]) => (
          <div className="admLine" key={name}>
            <div>
              <strong>{name}</strong>
              <small>{from}</small>
            </div>
            <span className="admTag">Always available</span>
          </div>
        ))}
      </article>
    </div>
  );
}
