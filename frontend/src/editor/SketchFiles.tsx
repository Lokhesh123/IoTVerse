import { useEffect, useState } from "react";
import { Plus, Download, Trash2, Upload } from "lucide-react";
import { validFile, type Project } from "../model";
import { Sketch } from "./Sketch";
import { ShareLibrary } from "./ShareLibrary";
import { api } from "../school/api";
const main = "sketch.ino";
const BUILTIN = [
  "Wire",
  "SPI",
  "EEPROM",
  "Servo",
  "Adafruit_GFX",
  "Adafruit_SSD1306",
  "IoTVerse",
];
type Added = { name: string; version: string; includes: string[] };
// Libraries administrators installed, fetched once per page load.
let added: Promise<Added[]> | null = null;
export const installedLibraries = (fresh = false): Promise<Added[]> =>
  (added =
    !fresh && added
      ? added
      : fetch("/api/libraries")
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => []));
export function SketchFiles({
  p,
  log,
  dark,
  update,
}: {
  p: Project;
  log: string;
  dark: boolean;
  update: (p: Project) => void;
}) {
  const [file, set] = useState(main);
  const [extra, setExtra] = useState<Added[]>([]);
  const [owners, setOwners] = useState<Record<string, string>>({});
  const [sharing, setSharing] = useState(false);
  const refresh = () => {
    void installedLibraries().then(setExtra);
    // Who shared each user library; only signed-in users can see this.
    if (sessionStorage.getItem("iv.token"))
      api<{ libraries: { name: string; owner: string }[] }>("libraries")
        .then((r) =>
          setOwners(
            Object.fromEntries(r.libraries.map((l) => [l.name, l.owner])),
          ),
        )
        .catch(() => {});
  };
  useEffect(refresh, []);
  const files = p.files ?? {};
  const code = file === main ? p.code : (files[file] ?? "");
  function change(text: string, name = file) {
    update(
      name === main
        ? { ...p, code: text }
        : { ...p, files: { ...files, [name]: text } },
    );
  }
  function add(name: string, text = "") {
    if (!validFile(name))
      return alert(
        "Choose a unique .ino filename starting with a letter and using only letters, digits or underscores. The main tab is sketch.ino.",
      );
    if (Object.hasOwn(files, name)) return alert("This file already exists.");
    change(text, name);
    set(name);
  }
  function library(header: string) {
    if (header === "__share") return setSharing(true);
    if (!header) return;
    const include = "#include <" + header + ">";
    if (!p.code.includes(include)) change(include + "\n" + p.code, main);
    set(main);
  }
  return (
    <>
      <div className="filename">
        <select
          aria-label="Sketch file"
          value={file}
          onChange={(e) => set(e.target.value)}
        >
          {[main, ...Object.keys(files).sort()].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button
          title="Add Arduino tab"
          onClick={() => {
            const name = prompt("New Arduino file", "helpers.ino");
            if (name) add(name);
          }}
        >
          <Plus />
        </button>
        {file !== main && (
          <button
            title="Remove Arduino tab"
            onClick={() => {
              if (!confirm("Delete " + file + "?")) return;
              const next = { ...files };
              delete next[file];
              update({ ...p, files: next });
              set(main);
            }}
          >
            <Trash2 />
          </button>
        )}
        <select
          aria-label="Add installed library"
          value=""
          onChange={(e) => library(e.target.value)}
        >
          <option value="">Libraries</option>
          <optgroup label="Built in">
            {BUILTIN.map((x) => (
              <option key={x}>{x}.h</option>
            ))}
          </optgroup>
          {extra.length > 0 && (
            <optgroup label="Added in this classroom · Uno, Nano and Upload builds">
              {extra.map((l) => {
                const header =
                  l.includes?.[0] ?? l.name.replace(/\W+/g, "_") + ".h";
                return (
                  <option
                    key={l.name}
                    value={header}
                    title={l.name + " " + l.version}
                  >
                    {header} · {l.name} {l.version}
                    {owners[l.name] ? " · shared by " + owners[l.name] : ""}
                  </option>
                );
              })}
            </optgroup>
          )}
          <option value="__share">＋ Share your own library (.zip)…</option>
        </select>
        {sharing && (
          <ShareLibrary
            close={() => setSharing(false)}
            added={(header) => {
              refresh();
              if (header) library(header);
            }}
          />
        )}
        <label title="Upload Arduino file">
          <Upload />
          <input
            hidden
            type="file"
            accept=".ino"
            aria-label="Upload Arduino file"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > 32768 || !f.name.endsWith(".ino"))
                return alert("Upload an .ino file up to 32 KiB.");
              try {
                const text = await f.text();
                if (f.name === main) {
                  if (confirm("Replace sketch.ino?")) {
                    change(text, main);
                    set(main);
                  }
                } else add(f.name, text);
              } catch {
                alert("Could not read this file.");
              }
            }}
          />
        </label>
        <a
          title="Download tab"
          download={file}
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(code)}
        >
          <Download />
        </a>
      </div>
      <div className="code">
        <Sketch
          key={file}
          filename={file}
          code={code}
          log={log}
          dark={dark}
          change={change}
        />
      </div>
    </>
  );
}
