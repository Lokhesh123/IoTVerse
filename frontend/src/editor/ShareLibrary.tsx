import { useEffect, useState } from "react";
import { BookOpen, Globe, Trash2, Upload, X } from "lucide-react";
import { api } from "../school/api";
import { installedLibraries } from "./SketchFiles";
import "../flash/flash.css";

type Shared = {
  name: string;
  size_kb: number;
  created_at: string;
  owner: string;
  mine: boolean | number;
};

async function failure(r: Response) {
  const t = await r.text();
  try {
    const j = JSON.parse(t);
    return j.message || j.error || t;
  } catch {
    return t || "HTTP " + r.status;
  }
}

// Lets any signed-in user share an Arduino library with the classroom. The
// library becomes public, so the dialog asks the user to accept that first.
export function ShareLibrary({
  close,
  added,
}: {
  close: () => void;
  added: (header?: string) => void;
}) {
  const signedIn = !!sessionStorage.getItem("iv.token");
  const [file, setFile] = useState<File | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, say] = useState("");
  const [shared, setShared] = useState<{
    limit: number;
    libraries: Shared[];
  }>();
  const load = () =>
    api<{ limit: number; libraries: Shared[] }>("libraries")
      .then(setShared)
      .catch((e) => say(e.message));
  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn]);
  const mine = shared?.libraries.filter((l) => !!l.mine) ?? [];

  async function upload() {
    if (!file) return;
    if (!/\.zip$/i.test(file.name) || file.size > 8 << 20)
      return say("Choose a .zip library of at most 8 MiB.");
    setBusy(true);
    say("Checking and installing " + file.name + "…");
    try {
      const r = await fetch("/api/school/libraries/upload?agree=public", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          Authorization: "Bearer " + sessionStorage.getItem("iv.token"),
        },
        body: file,
      });
      if (!r.ok) throw Error(await failure(r));
      const { name } = (await r.json()) as { name: string };
      const list = await installedLibraries(true);
      const header = list.find((l) => l.name === name)?.includes?.[0];
      say(
        "Shared " +
          name +
          ". Everyone can now use it" +
          (header ? " with #include <" + header + ">." : "."),
      );
      setFile(null);
      setAgree(false);
      await load();
      added(header);
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(name: string) {
    if (
      !confirm(
        "Remove " + name + "? Sketches that include it will stop building.",
      )
    )
      return;
    setBusy(true);
    try {
      const r = await fetch("/api/school/libraries/remove", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + sessionStorage.getItem("iv.token"),
        },
        body: JSON.stringify({ name }),
      });
      if (!r.ok) throw Error(await failure(r));
      await installedLibraries(true);
      say("Removed " + name + ".");
      await load();
      added();
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="flashBack"
      role="dialog"
      aria-modal="true"
      aria-label="Share your library"
      onClick={(e) => e.target === e.currentTarget && !busy && close()}
    >
      <div className="flash shareLib">
        <div className="fhead">
          <BookOpen />
          <div>
            <h3>Share your library</h3>
            <small>Upload an Arduino library as a .zip, up to 8 MiB</small>
          </div>
          <button aria-label="Close" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {!signedIn ? (
          <p className="fhelp">
            Sign in under Learn → Account to share a library.
          </p>
        ) : (
          <>
            <div className="fnote" role="note">
              <Globe />
              <div>
                <strong>Your library will be public.</strong> Every user of this
                classroom can see it, include it in their sketches and read its
                code for study purposes. Your name is shown as the person who
                shared it. Only upload code you wrote or are allowed to share,
                and never put passwords or keys in it.
              </div>
            </div>
            <label className="shareFile">
              <Upload />
              <span>{file ? file.name : "Choose a .zip file"}</span>
              <input
                type="file"
                accept=".zip"
                aria-label="Library zip file"
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <label className="shareAgree">
              <input
                type="checkbox"
                checked={agree}
                disabled={busy}
                onChange={(e) => setAgree(e.target.checked)}
              />
              I understand that my library will be public and others can use it
              for study purposes.
            </label>
            <div className="factions">
              <button
                className="primary"
                disabled={!file || !agree || busy}
                onClick={() => void upload()}
              >
                <Upload /> Share library
              </button>
            </div>
            {note && (
              <p className="fhelp" aria-live="polite">
                {note}
              </p>
            )}
            <div className="shareList">
              <strong>
                Your shared libraries
                {shared ? " · " + mine.length + " of " + shared.limit : ""}
              </strong>
              {mine.length === 0 ? (
                <small>None yet.</small>
              ) : (
                mine.map((l) => (
                  <div key={l.name}>
                    <span>
                      {l.name} <small>{l.size_kb} KiB</small>
                    </span>
                    <button
                      aria-label={"Remove " + l.name}
                      disabled={busy}
                      onClick={() => void remove(l.name)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))
              )}
            </div>
            <p className="fhelp">
              Shared libraries build for Uno and Nano in the simulator and for
              every board under Upload. The ESP32 and R4 simulator uses its own
              built-in stand-ins.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
