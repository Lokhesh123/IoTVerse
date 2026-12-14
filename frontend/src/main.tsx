import { createRoot } from "react-dom/client";
import {
  useState,
  useEffect,
  useRef,
  useMemo,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  Cpu,
  Sun,
  Moon,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Play,
  Pause,
  Square,
  RotateCcw,
  Save,
  FolderOpen,
  LayoutGrid,
  CircuitBoard,
  Terminal,
  Download,
  Upload,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { Art } from "./components/Art";
import { lessons, parse, sample, type Project } from "./model";
import { Canvas } from "./simulator/Canvas";
import { network } from "./simulator/wiring/network";
import { empty, useLive } from "./stores/live";
import { Sketch } from "./editor/Sketch";

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    alert("Browser storage unavailable. Export a copy.");
  }
}
function App() {
  const [dark, theme] = useState(read("iv.dark", false));
  const [page, show] = useState(read("iv.page", 0));
  const [p, edit] = useState<Project>(read("iv.draft", sample(0)));
  const [saved, store] = useState<Project[]>(read("iv.projects", []));
  const [version, bump] = useState(0);
  useEffect(() => {
    write("iv.dark", dark);
    write("iv.page", page);
  }, [dark, page]);
  useEffect(() => {
    write("iv.draft", {
      ...p,
      nodes: p.nodes.map((n) =>
        n.data.kind === "button" ? { ...n, data: { ...n.data, value: 0 } } : n,
      ),
    });
  }, [p]);
  function open(project: Project) {
    edit(project);
    bump((v) => v + 1);
    show(1);
  }
  function load(file: File | undefined) {
    if (!file) return;
    file.text().then(
      (text) => {
        try {
          open(parse(text));
        } catch (e) {
          alert("Import failed. " + (e as Error).message);
        }
      },
      () => alert("Import failed. The file could not be read."),
    );
  }
  function save() {
    if (!p.name.trim()) return alert("Enter a project name.");
    if (
      saved.some((s) => s.name === p.name) &&
      !confirm("Replace saved copy of " + p.name + "?")
    )
      return;
    const list = [p, ...saved.filter((s) => s.name !== p.name)];
    store(list);
    write("iv.projects", list);
  }
  return (
    <div className={dark ? "dark" : ""}>
      <header>
        <button className="brand" onClick={() => show(0)}>
          <i>
            <Cpu />
          </i>
          IoTVerse
        </button>
        <nav>
          {[LayoutGrid, CircuitBoard, FolderOpen].map((Icon, i) => (
            <button
              key={i}
              className={i === page ? "active" : ""}
              onClick={() => show(i)}
            >
              <Icon />
              {["Dashboard", "Simulator", "My projects"][i]}
            </button>
          ))}
        </nav>
        <button title="Switch theme" onClick={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <span className="guest">G</span>
      </header>
      {page === 1 ? (
        <Lab
          key={version}
          p={p}
          edit={edit}
          save={save}
          load={load}
          dark={dark}
          fresh={() => open(sample(-1))}
        />
      ) : (
        <main>
          {page === 0 && (
            <>
              <div className="hero">
                <div className="orbit">
                  <Art k="uno" />
                </div>
                <small>
                  <span /> ARDUINO UNO R3
                </small>
                <h1>Your electronics lab</h1>
                <p>Build a circuit, write a sketch and watch it run.</p>
                <div className="row">
                  <button className="white" onClick={() => open(sample(-1))}>
                    <Plus />
                    New simulation
                  </button>
                  <button className="ghost" onClick={() => show(1)}>
                    Open workspace <ArrowRight />
                  </button>
                </div>
              </div>
              <div className="section">
                <h2>Starter experiments</h2>
                <span>Beginner • 3 labs</span>
              </div>
              <section>
                {lessons.map(([name, tag, desc], i) => (
                  <button
                    key={name}
                    className={"card c" + i}
                    onClick={() => open(sample(i))}
                  >
                    <div className="picture">
                      <Art
                        k={i === 0 ? "led" : i === 1 ? "button" : "pot"}
                        value={i === 2 ? 65 : 0}
                      />
                    </div>
                    <article>
                      <small>
                        0{i + 1} &nbsp; / &nbsp; {tag}
                      </small>
                      <h3>
                        {name} <ArrowUpRight />
                      </h3>
                      <p>{desc}</p>
                    </article>
                  </button>
                ))}
              </section>
            </>
          )}
          <div className="section">
            <h2>{page === 0 ? "Recent projects" : "My projects"}</h2>
            {page === 0 ? (
              <button onClick={() => show(2)}>
                View all <ArrowRight />
              </button>
            ) : (
              <button className="primary" onClick={() => open(sample(-1))}>
                <Plus />
                New simulation
              </button>
            )}
          </div>
          {[p, ...saved.slice(0, page === 0 ? 2 : undefined)].map((s, i) => (
            <button className="project" key={i} onClick={() => open(s)}>
              <i>
                <CircuitBoard />
              </i>
              <strong>{s.name || "Untitled"}</strong>
              <span>{i ? "Saved locally" : "Current draft"}</span>
              <span>{s.nodes.length} parts</span>
              <ArrowRight />
            </button>
          ))}
        </main>
      )}
    </div>
  );
}
function Lab({
  p,
  edit,
  save,
  load,
  dark,
  fresh,
}: {
  p: Project;
  edit: Dispatch<SetStateAction<Project>>;
  save: () => void;
  load: (file: File | undefined) => void;
  dark: boolean;
  fresh: () => void;
}) {
  const net = useMemo(() => network(p), [p.nodes, p.edges]);
  const [status, set] = useState("Ready"),
    [log, report] = useState(""),
    [tab, select] = useState(0);
  const worker = useRef<Worker | null>(null),
    request = useRef<AbortController | null>(null),
    hex = useRef("");
  const latest = useRef(net);
  latest.current = net;
  const live = useLive();
  const running = status === "Running",
    paused = status === "Paused",
    busy = status === "Compiling" || status === "Pausing";
  function stop() {
    request.current?.abort();
    worker.current?.terminate();
    worker.current = null;
    useLive.setState(empty);
    set("Ready");
  }
  useEffect(
    () => () => {
      worker.current?.terminate();
      request.current?.abort();
      useLive.setState(empty);
    },
    [],
  );
  useEffect(() => {
    if (net.blocked && worker.current) stop();
    else worker.current?.postMessage({ net });
  }, [net]);
  function boot() {
    stop();
    if (latest.current.blocked) {
      select(2);
      return;
    }
    const w = new Worker(
      new URL("./simulator/workers/run.ts", import.meta.url),
      { type: "module" },
    );
    worker.current = w;
    w.onerror = (e) => {
      stop();
      report(e.message);
      select(1);
    };
    w.onmessage = ({ data }) => {
      if (worker.current !== w) return;
      if (data.paused) return set("Paused");
      if (worker.current === w)
        useLive.setState((s) => ({
          ...data,
          serial: (s.serial + data.serial).slice(-16000),
        }));
    };
    w.postMessage({ hex: hex.current, net: latest.current });
    set("Running");
    select(0);
  }
  async function run() {
    if (running || paused) {
      worker.current?.postMessage({ pause: running });
      set(running ? "Pausing" : "Running");
      return;
    }
    if (net.blocked) {
      select(2);
      return;
    }
    const ctrl = new AbortController();
    request.current = ctrl;
    set("Compiling");
    select(1);
    report("Building for Arduino Uno…");
    try {
      const r = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: p.code,
        signal: ctrl.signal,
      });
      const result = await r.json();
      if (ctrl.signal.aborted) return;
      report(result.diagnostics);
      if (!r.ok || !result.hex) {
        set("Build failed");
        return;
      }
      hex.current = result.hex;
      boot();
    } catch {
      if (!ctrl.signal.aborted) {
        report("Compiler unavailable. Check the API and Docker.");
        set("Build failed");
      }
    }
  }
  const lesson = lessons.find((l) => l[0] === p.name);
  return (
    <>
      <div className="tools">
        <input
          aria-label="Project name"
          value={p.name}
          onChange={(e) => edit({ ...p, name: e.target.value })}
        />
        <button title="New project" onClick={fresh}>
          <Plus />
        </button>
        <button title="Save locally" onClick={save}>
          <Save />
          {"Save"}
        </button>
        <a
          title="Export project"
          download="circuit.json"
          href={
            "data:application/json;charset=utf-8," +
            encodeURIComponent(JSON.stringify(p))
          }
        >
          <Download />
        </a>
        <label title="Import project">
          <Upload />
          <input
            type="file"
            accept="application/json,.json"
            aria-label="Import project"
            onChange={(e) => {
              load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <span className="status">
          {status} · {(live.ms / 1000).toFixed(2)} s
        </span>
        <button className="primary" disabled={busy} onClick={run}>
          {running ? <Pause /> : <Play />}
          {running ? "Pause" : paused ? "Resume" : "Run"}
        </button>
        <button
          title="Stop"
          disabled={!running && !paused && !busy}
          onClick={stop}
        >
          <Square />
        </button>
        <button title="Reset" disabled={!running && !paused} onClick={boot}>
          <RotateCcw />
        </button>
      </div>
      <div className="workspace">
        <Canvas p={p} edit={edit} />
        <div className="right">
          <div className="filename">
            sketch.ino{" "}
            <a
              download="sketch.ino"
              href={
                "data:text/plain;charset=utf-8," + encodeURIComponent(p.code)
              }
            >
              <Download />
            </a>
          </div>
          <div className="code">
            <Sketch
              dark={dark}
              code={p.code}
              log={log}
              change={(code) => {
                stop();
                report("");
                edit((p) => ({ ...p, code }));
              }}
            />
          </div>
          <div className="console">
            <div className="row">
              <Terminal />
              {[
                "Serial",
                "Build",
                "Checks " + net.warnings.length,
                ...(lesson ? ["Guide"] : []),
              ].map((t, i) => (
                <button
                  className={tab === i ? "active" : ""}
                  key={i}
                  onClick={() => select(i)}
                >
                  {t}
                </button>
              ))}
            </div>
            <pre
              ref={(el) => {
                if (el && tab === 0) el.scrollTop = el.scrollHeight;
              }}
            >
              {
                [
                  live.serial || "Waiting for serial output…",
                  log || "Run to compile your sketch.",
                  <>
                    {net.warnings.join("\n") || "Basic wiring checks passed."}
                    {"\n\nUno wires · Select a pin to move a wire\n"}
                    {p.edges.map((edge) => {
                      const board = p.nodes.find((n) => n.data.kind === "uno");
                      if (
                        !board ||
                        (edge.source !== board.id && edge.target !== board.id)
                      )
                        return null;
                      const from = edge.source === board.id;
                      const key = from ? "sourceHandle" : "targetHandle";
                      const pin = edge[key] ?? "";
                      const other = from
                        ? edge.target + ":" + edge.targetHandle
                        : edge.source + ":" + edge.sourceHandle;
                      return (
                        <span className="flex items-center gap-2" key={edge.id}>
                          {net.ports.includes(pin) ? (
                            <select
                              aria-label={"Pin for " + other}
                              value={pin}
                              onChange={(e) => {
                                const next = e.target.value;
                                edit((s) => ({
                                  ...s,
                                  edges: s.edges.map((w) =>
                                    w.id === edge.id
                                      ? { ...w, [key]: next }
                                      : w,
                                  ),
                                }));
                              }}
                            >
                              {net.ports.map((port) => (
                                <option key={port}>{port}</option>
                              ))}
                            </select>
                          ) : (
                            pin
                          )}
                          ↔ {other}
                          <button
                            aria-label={"Disconnect " + pin + " from " + other}
                            onClick={() =>
                              edit((s) => ({
                                ...s,
                                edges: s.edges.filter((w) => w.id !== edge.id),
                              }))
                            }
                          >
                            Remove
                          </button>
                        </span>
                      );
                    })}
                    {
                      "\nYellow GPIO = driven high · Cyan = input high\nBuilt-in LED follows D13."
                    }
                  </>,
                  lesson?.slice(2).join("\n\n"),
                ][tab]
              }
            </pre>
          </div>
        </div>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
