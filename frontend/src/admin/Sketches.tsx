import { useEffect, useState } from "react";
import {
  FilePlus2,
  Copy,
  Save,
  Hammer,
  Eye,
  EyeOff,
  Trash2,
  Play,
  ArrowLeft,
} from "lucide-react";
import { api } from "../school/api";
import { loadTemplate } from "../school/config";
import { part, sample, source, type Project } from "../model";
import { boards, extended, type BoardKey } from "../simulator/boards";
import { boardExample } from "../simulator/boardExample";
import { Sketch } from "../editor/Sketch";

type Row = {
  id: number;
  title: string;
  published: boolean;
  updated_at: string;
};
// Boards offered for a new sketch; any board can still come from a draft.
const CHOICES: [string, string][] = [
  ["uno", "Arduino Uno R3"],
  ["nano", "Arduino Nano"],
  ...(Object.keys(boards) as BoardKey[])
    .filter(
      (k) =>
        boards[k].native &&
        /^(esp32|esp32s3|esp32c3|minima|unor4wifi|nanor4)$/.test(boards[k].id),
    )
    .map((k) => [k, boards[k].name] as [string, string]),
];
const STARTER = `// Describe what this sketch teaches in the first comment.

void setup() {
  Serial.begin(9600);
}

void loop() {
}
`;
function blank(board: string): Project {
  if (extended(board))
    return { ...boardExample(board), name: "New sketch", code: STARTER };
  return {
    ...sample(-1),
    name: "New sketch",
    code: STARTER,
    nodes: [part(board as "uno" | "nano", 60, 210, "uno")],
  };
}
const boardOf = (p: Project) =>
  p.nodes.find(
    (n) =>
      n.data.kind === "uno" || n.data.kind === "nano" || extended(n.data.kind),
  )?.data.kind ?? "uno";

// Sketches administrators publish: each is a classroom template (circuit and
// code) that every user sees on the dashboard and can open in the simulator.
export function Sketches({
  draft,
  open,
  dark,
}: {
  draft: Project;
  open: (p: Project) => void;
  dark: boolean;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [edit, setEdit] = useState<{
    id: number;
    p: Project;
    published: boolean;
  }>();
  const [note, say] = useState("");
  const [log, setLog] = useState("");
  const [busy, wait] = useState(false);
  const reload = () =>
    api<{ templates: Row[] }>("admin").then((d) => setRows(d.templates));
  useEffect(() => {
    reload().catch((e) => say(e.message));
  }, []);
  async function task(f: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await f();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function save(published = edit!.published) {
    if (!edit) return;
    const title = edit.p.name.trim();
    if (!title) return say("Give the sketch a title.");
    await task(async () => {
      await api("admin/template", {
        id: edit.id,
        title,
        published,
        circuit: { ...edit.p, name: title },
      });
      await reload();
      if (!edit.id) {
        const made = (await api<{ templates: Row[] }>("admin")).templates.find(
          (t) => t.title === title,
        );
        setEdit({ ...edit, id: made?.id ?? 0, published });
      } else setEdit({ ...edit, published });
      say(
        published
          ? "Published. Every user now sees it under Classroom templates."
          : "Saved as a draft. Only administrators can open it.",
      );
    });
  }
  async function verify() {
    if (!edit) return;
    const b = boardOf(edit.p);
    if (extended(b))
      return say(
        "Check build covers Uno and Nano. Use the simulator's Upload dialog to build ESP32 and R4 firmware.",
      );
    await task(async () => {
      const r = await fetch("/api/compile?board=" + b, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: source(edit.p),
      });
      const j = await r.json();
      setLog(j.diagnostics ?? "");
      say(
        r.ok && j.hex
          ? "Build succeeded."
          : "Build failed. Errors are marked in the editor.",
      );
    });
  }

  if (edit) {
    const b = boardOf(edit.p);
    return (
      <div className="admSketch">
        <div className="admTools">
          <button onClick={() => (setEdit(undefined), setLog(""), say(""))}>
            <ArrowLeft /> All sketches
          </button>
          <input
            aria-label="Sketch title"
            value={edit.p.name}
            maxLength={120}
            onChange={(e) =>
              setEdit({ ...edit, p: { ...edit.p, name: e.target.value } })
            }
          />
          <select
            aria-label="Board"
            value={b}
            onChange={(e) => {
              if (
                edit.p.nodes.length > 1 &&
                !confirm(
                  "Switching board resets the circuit to just the board. Keep the code?",
                )
              )
                return;
              setEdit({
                ...edit,
                p: {
                  ...blank(e.target.value),
                  name: edit.p.name,
                  code: edit.p.code,
                },
              });
            }}
          >
            {!CHOICES.some(([k]) => k === b) && (
              <option value={b}>{extended(b) ? boards[b].name : b}</option>
            )}
            {CHOICES.map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
          <span className={"admTag" + (edit.published ? " live" : "")}>
            {edit.published ? "Published" : "Draft"}
          </span>
        </div>
        <div className="admEditor">
          <Sketch
            filename="sketch.ino"
            code={edit.p.code}
            dark={dark}
            log={log}
            change={(code) => setEdit({ ...edit, p: { ...edit.p, code } })}
          />
        </div>
        <small>
          {edit.p.nodes.length} parts · {edit.p.edges.length} wires
          {edit.p.files && Object.keys(edit.p.files).length
            ? " · " + (Object.keys(edit.p.files).length + 1) + " tabs"
            : ""}
          . Wire the circuit in the simulator, then use New from simulator draft
          to capture it.
        </small>
        <div className="row admActions">
          <button disabled={busy} onClick={verify}>
            <Hammer /> Check build
          </button>
          <button disabled={busy} onClick={() => save(false)}>
            <Save /> Save draft
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => save(true)}
          >
            <Eye /> {edit.published ? "Update published" : "Publish to users"}
          </button>
          {edit.published && (
            <button disabled={busy} onClick={() => save(false)}>
              <EyeOff /> Unpublish
            </button>
          )}
          <button disabled={busy} onClick={() => open({ ...edit.p })}>
            <Play /> Try in simulator
          </button>
        </div>
        {note && <div role="status">{note}</div>}
        {log && <pre className="admLog">{log}</pre>}
      </div>
    );
  }
  return (
    <div className="adminPanel">
      <div className="admTools">
        <button
          className="primary"
          onClick={() => setEdit({ id: 0, published: false, p: blank("uno") })}
        >
          <FilePlus2 /> New sketch
        </button>
        <button
          onClick={() =>
            setEdit({
              id: 0,
              published: false,
              p: { ...structuredClone(draft), name: draft.name || "Untitled" },
            })
          }
        >
          <Copy /> New from simulator draft
        </button>
        <small>
          Current draft: {draft.name || "Untitled"} · {draft.nodes.length} parts
        </small>
      </div>
      {note && <div role="status">{note}</div>}
      <article>
        {!rows.length && (
          <p>
            No sketches yet. Write one here, or build a circuit in the simulator
            and capture it.
          </p>
        )}
        {rows.map((t) => (
          <div className="admLine" key={t.id}>
            <div>
              <strong>{t.title}</strong>
              <small>Updated {new Date(t.updated_at).toLocaleString()}</small>
            </div>
            <span className={"admTag" + (t.published ? " live" : "")}>
              {t.published ? "Published" : "Draft"}
            </span>
            <button
              disabled={busy}
              onClick={() =>
                task(async () =>
                  setEdit({
                    id: t.id,
                    published: t.published,
                    p: await loadTemplate(t.id),
                  }),
                )
              }
            >
              Edit
            </button>
            <button
              disabled={busy}
              onClick={() =>
                task(async () => {
                  const p = await loadTemplate(t.id);
                  await api("admin/template", {
                    id: t.id,
                    title: t.title,
                    published: !t.published,
                    circuit: p,
                  });
                  await reload();
                })
              }
            >
              {t.published ? "Unpublish" : "Publish"}
            </button>
            <button
              aria-label={"Delete " + t.title}
              className="danger"
              disabled={busy}
              onClick={() => {
                if (confirm("Delete " + t.title + "? Users lose access to it."))
                  void task(async () => {
                    await api("admin/template/delete", { id: t.id });
                    await reload();
                  });
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </article>
    </div>
  );
}
