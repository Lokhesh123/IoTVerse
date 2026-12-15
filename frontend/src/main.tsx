import { StarterGallery } from "./StarterGallery";
import { applyCatalog, useConfig, loadTemplate } from "./school/config";
import { api as schoolApi, type Catalog } from "./school/api";
import { BluetoothLamp } from "./simulator/BluetoothLamp";
import { PeerPanel } from "./simulator/PeerPanel";
import { Firmware } from "./simulator/Firmware";
import { extended, controller, boards, program } from "./simulator/boards";
import { boardLab } from "./simulator/boardLabs";
import { Pair } from "./school/Pair";
import { Guide, AudioControl } from "./simulator/Guide";
import { School } from "./school/School";
import { GraduationCap, Cloud } from "lucide-react";
import { Scope } from "./simulator/Scope";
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
  Radio,
  Send,
  Hammer,
  Usb,
  ListChecks,
  Activity,
  Users,
  BookOpen,
  Gauge,
  ExternalLink,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { Art } from "./components/Art";
import { lessons, parse, sample, type Project } from "./model";
import { Canvas } from "./simulator/Canvas";
import { network } from "./simulator/wiring/network";
import { empty, note, offline, useBridge, useLive } from "./stores/live";
import { connect, url, type Client } from "./net/mqtt";
import { ROOT, device, full, leaf, type Frame as Wire } from "./net/wire";
import { SketchFiles } from "./editor/SketchFiles";
import { Flash } from "./flash/Flash";
import { AdminApp } from "./admin/AdminApp";
import { source, diagnostics } from "./model";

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
  const templates = useConfig((s) => s.templates);
  useEffect(() => {
    schoolApi<Catalog>("catalog")
      .then(applyCatalog)
      .catch(() => {});
  }, []);
  const [dark, theme] = useState(read("iv.dark", false));
  const [page, show] = useState(read("iv.page", 0));
  // The administrator console has its own address and chrome.
  const [adminView, setAdminView] = useState(() =>
    location.pathname.startsWith("/admin"),
  );
  const [learnTab, setLearnTab] = useState("Learn");
  useEffect(() => {
    const sync = () => setAdminView(location.pathname.startsWith("/admin"));
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, []);
  function leaveConsole(tab?: string) {
    history.pushState(null, "", "/");
    setAdminView(false);
    if (tab) {
      setLearnTab(tab);
      show(3);
    }
  }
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
  const [guide, setGuide] = useState<string>();
  function open(project: Project, instructions?: string) {
    setGuide(instructions);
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
  if (adminView)
    return (
      <div className={dark ? "dark" : ""}>
        <AdminApp
          dark={dark}
          theme={() => theme(!dark)}
          draft={p}
          open={(project) => {
            leaveConsole();
            open(project);
          }}
          leave={leaveConsole}
        />
      </div>
    );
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
          {[LayoutGrid, CircuitBoard, FolderOpen, GraduationCap, Cloud].map(
            (Icon, i) => (
              <button
                key={i}
                className={i === page ? "active" : ""}
                onClick={() => show(i)}
              >
                <Icon />
                {["Dashboard", "Simulator", "My projects", "Learn", "Cloud"][i]}
              </button>
            ),
          )}
        </nav>
        <button title="Switch theme" onClick={() => theme(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button className="guest" title="Account" onClick={() => show(5)}>
          {sessionStorage.getItem("iv.token") ? "Me" : "G"}
        </button>
      </header>
      {page >= 3 ? (
        <School
          key={page}
          start={page === 3 ? learnTab : page === 4 ? "Cloud" : "Account"}
          p={p}
          open={open}
        />
      ) : page === 1 ? (
        <Lab
          guide={guide}
          key={version}
          p={p}
          edit={edit}
          save={save}
          load={load}
          dark={dark}
          fresh={() => open(sample(-1))}
          cloud={() => show(4)}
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
              {templates.length > 0 && (
                <>
                  <div className="section">
                    <h2>Classroom templates</h2>
                  </div>
                  <div className="filters">
                    {templates.map((t) => (
                      <button
                        className="choice"
                        key={t.id}
                        onClick={() => {
                          if (
                            confirm(
                              "Open " +
                                t.title +
                                " and replace the current draft?",
                            )
                          )
                            loadTemplate(t.id)
                              .then(open)
                              .catch((e) => alert(e.message));
                        }}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <StarterGallery open={open} />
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
  guide,
  p,
  edit,
  save,
  load,
  dark,
  fresh,
  cloud,
}: {
  p: Project;
  edit: Dispatch<SetStateAction<Project>>;
  save: () => void;
  load: (file: File | undefined) => void;
  dark: boolean;
  guide?: string;
  fresh: () => void;
  cloud: () => void;
}) {
  const [speed, rate] = useState(1);
  const [flashing, flash] = useState(false);
  const samples = useRef<Record<string, number>[]>([]);
  const net = useMemo(() => network(p), [p.nodes, p.edges]);
  const [status, set] = useState("Ready"),
    [log, report] = useState(""),
    [tab, select] = useState(guide ? 6 : 0),
    [topic, retopic] = useState("lamp"),
    [payload, repayload] = useState("1");
  const worker = useRef<Worker | null>(null),
    request = useRef<AbortController | null>(null),
    hex = useRef("");
  const client = useRef<Client | null>(null),
    board = useRef(""),
    waiting = useRef<string[]>([]);
  const model = extended(net.board) ? boards[net.board] : undefined;
  const runningBoard = useRef(net.board);
  const latest = useRef(net);
  latest.current = net;
  const live = useLive(),
    bridge = useBridge();
  const running = status === "Running",
    paused = status === "Paused",
    busy = status === "Compiling" || status === "Pausing";
  function unplug() {
    client.current?.close();
    client.current = null;
    board.current = "";
    waiting.current = [];
    useBridge.setState({ ...offline, log: useBridge.getState().log });
  }
  function stop() {
    request.current?.abort();
    worker.current?.terminate();
    worker.current = null;
    unplug();
    samples.current = [];
    useLive.setState(empty);
    set("Ready");
  }
  // The sketch frames messages over the UART; this relays them to the broker
  // and feeds replies back into the receive register.
  function relay(frames: Wire[], w: Worker) {
    for (const { type, fields } of frames) {
      const [one = "", two = ""] = fields;
      if (type === "R") {
        board.current = device(one);
        useBridge.setState({ device: board.current });
        if (!extended(runningBoard.current)) w.postMessage({ link: true });
        for (const filter of waiting.current.splice(0))
          client.current?.subscribe(full(board.current, filter));
      }
      if (type === "P" && board.current && one) {
        client.current?.publish(full(board.current, one), two);
        note(false, one, two);
      }
      if (type === "S" && one) {
        if (board.current) client.current?.subscribe(full(board.current, one));
        else waiting.current.push(one);
      }
    }
  }
  function plug(w: Worker) {
    useBridge.setState({ ...offline, detail: "Reaching the broker…", log: [] });
    client.current = connect(url(), {
      onStatus: (up, detail) => {
        useBridge.setState({ up, detail });
        if (worker.current === w) w.postMessage({ online: up });
      },
      onMessage: ({ topic, payload }) => {
        const name = leaf(board.current, topic);
        note(true, name, payload);
        if (worker.current === w)
          w.postMessage({ deliver: { topic: name, payload } });
      },
    });
  }
  function hand(topic: string, payload: string) {
    if (!client.current || !board.current) return;
    client.current.publish(full(board.current, topic), payload);
  }
  useEffect(
    () => () => {
      worker.current?.terminate();
      request.current?.abort();
      client.current?.close();
      useLive.setState(empty);
      useBridge.setState(offline);
    },
    [],
  );
  useEffect(() => {
    if ((net.blocked || runningBoard.current !== net.board) && worker.current)
      stop();
    else worker.current?.postMessage({ net });
    // Wiring or unwiring the module while a sketch runs takes effect at once.
    const w = worker.current;
    if (!w) return;
    if (net.radio && !client.current) plug(w);
    if (!net.radio && client.current) unplug();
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
    runningBoard.current = latest.current.board;
    worker.current = w;
    w.onerror = (e) => {
      stop();
      report(e.message);
      select(1);
    };
    w.onmessage = ({ data }) => {
      if (worker.current !== w) return;
      if (data.paused) return set("Paused");
      if (data.frames?.length) relay(data.frames, w);
      samples.current.push(data.values);
      if (samples.current.length > 200) samples.current.shift();
      useLive.setState((s) => ({
        ...data,
        serial: (s.serial + data.serial).slice(-16000),
      }));
    };
    if (latest.current.radio) plug(w);
    w.postMessage({ speed, hex: hex.current, net: latest.current });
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
    report("Building for " + (model?.name ?? "Arduino " + net.board) + "…");
    try {
      const compile = () =>
        fetch("/api/compile?board=" + (model ? "behavior" : net.board), {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: extended(net.board) ? program(net.board, source(p)) : source(p),
          signal: ctrl.signal,
        });
      let r = await compile();
      for (let i = 0; r.status === 429 && i < 10; i++) {
        report("Compiler busy. Waiting for a slot…");
        await new Promise((resolve) => setTimeout(resolve, 1000));
        if (ctrl.signal.aborted) return;
        r = await compile();
      }
      const result = await r.json();
      if (ctrl.signal.aborted) return;
      sessionStorage.setItem(
        "iv.build",
        (model ? model.name + " · Behavioral C++\n" : "") +
          diagnostics(p, result.diagnostics),
      );
      report(
        (model ? model.name + " · Behavioral C++\n" : "") +
          diagnostics(p, result.diagnostics),
      );
      if (!r.ok || !result.hex) {
        set("Build failed");
        return;
      }
      if (latest.current.board !== net.board) {
        set("Ready");
        report("Board changed. Run again.");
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
        <div className="group">
          <span className="badge" title={model?.name ?? "Arduino " + net.board}>
            <Cpu />
            {model?.name ?? (net.board ? net.board.toUpperCase() : "No board")}
          </span>
          <input
            aria-label="Project name"
            value={p.name}
            onChange={(e) => edit({ ...p, name: e.target.value })}
          />
          {extended(net.board) && (
            <Firmware
              k={net.board}
              p={p}
              show={(message) => {
                report(message);
                select(1);
              }}
            />
          )}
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
        </div>
        <div className="group">
          <Gauge className="dim" />
          <select
            aria-label="Simulation speed"
            disabled={busy}
            value={speed}
            onChange={(e) => {
              rate(+e.target.value);
              worker.current?.postMessage({ speed: +e.target.value });
            }}
          >
            {[0.25, 0.5, 1, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
          <AudioControl live={live} playing={running} p={p} />
        </div>
        <span
          className="status"
          data-state={
            running
              ? "run"
              : paused
                ? "pause"
                : busy
                  ? "busy"
                  : status === "Build failed"
                    ? "fail"
                    : "idle"
          }
        >
          <span className="dot" />
          {status} · {(live.ms / 1000).toFixed(2)} s
        </span>
        <div className="group runs">
          <button
            className={"primary run" + (running ? " on" : "")}
            disabled={busy}
            onClick={run}
          >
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
          <button
            className="usb"
            title="Upload to a real board over USB"
            onClick={() => flash(true)}
          >
            <Usb />
            Upload
          </button>
        </div>
        {flashing && (
          <Flash p={p} board={net.board} close={() => flash(false)} />
        )}
      </div>
      <div className="workspace">
        <Canvas
          blink={(k, lab = "Blink") => {
            if (
              confirm(
                "Replace the current circuit and sketch with " +
                  boards[k].name +
                  " " +
                  lab +
                  "?",
              )
            ) {
              stop();
              report("");
              edit(boardLab(k, lab));
            }
          }}
          p={p}
          edit={edit}
        />
        <div className="right">
          <SketchFiles
            p={p}
            dark={dark}
            log={log}
            update={(next) => {
              stop();
              report("");
              edit(next);
            }}
          />
          <div className="console">
            <div className="row tabs">
              {(
                [
                  ["Serial", Terminal],
                  ["Build", Hammer],
                  ["Checks " + net.warnings.length, ListChecks],
                  ["Network", Radio],
                  ["Plot", Activity],
                  ["Pair", Users],
                  ["Guide", BookOpen],
                ] as const
              ).map(([t, Icon], i) => (
                <button
                  className={
                    (tab === i ? "active" : "") +
                    (i === 2 ? (net.warnings.length ? " warn" : " good") : "") +
                    (i === 3 && bridge.up ? " live" : "")
                  }
                  key={i}
                  onClick={() => select(i)}
                >
                  <Icon />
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
                    {"\n\nBoard wires · Select a pin to move a wire\n"}
                    {p.edges.map((edge) => {
                      const board = p.nodes.find((n) =>
                        controller(n.data.kind),
                      );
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
                    {"\nYellow GPIO = driven high · Cyan = input high\n" +
                      (model && !model.led
                        ? "No built-in LED mapped."
                        : "Built-in LED follows " +
                          (model?.led ?? "D13") +
                          ".")}
                  </>,
                  <span className="net">
                    {model?.ble && <BluetoothLamp key={model.id} />}
                    {(model?.ble || !!live.wireless?.bitrate) && (
                      <PeerPanel
                        radio={live.wireless}
                        send={(peer) => worker.current?.postMessage({ peer })}
                      />
                    )}
                    <span
                      className={
                        "netcard" + (bridge.up && bridge.device ? " up" : "")
                      }
                    >
                      <Radio />
                      <span>
                        <b>
                          {bridge.up && bridge.device
                            ? `Linked as ${bridge.device}. Topics live under ${full(bridge.device, "")}`
                            : bridge.detail}
                        </b>
                        {model
                          ? model.wifi
                            ? "\nVirtual WiFi " +
                              (live.wireless?.wifi ? "connected" : "offline") +
                              " · SSID IoTVerse (open) · MQTT mqtt:1883"
                            : "\nNo integrated WiFi in this profile."
                          : !net.radio &&
                            "\nAdd an ESP-01 WiFi module and wire VCC to 5V, GND to a ground pin, TX to D0 and RX to D1. Then Run."}
                        {net.radio &&
                          !bridge.device &&
                          "\nConnect a device with PubSubClient on ESP32 or R4 WiFi, or IoT.begin() on AVR."}
                      </span>
                      <button
                        className="cloudlink"
                        onClick={cloud}
                        title="Open the Cloud console"
                      >
                        <ExternalLink />
                        Cloud dashboard
                      </button>
                    </span>
                    <span className="netlabel">
                      Send to the board · it arrives only if the sketch
                      subscribed
                    </span>
                    <span className="sendrow">
                      <input
                        aria-label="Topic to send"
                        value={topic}
                        onChange={(e) => retopic(e.target.value)}
                      />
                      <input
                        aria-label="Payload to send"
                        value={payload}
                        onChange={(e) => repayload(e.target.value)}
                      />
                      <button
                        className="primary"
                        disabled={!bridge.up || !bridge.device}
                        onClick={() => hand(topic, payload)}
                      >
                        <Send />
                        Send
                      </button>
                    </span>
                    <span className="netlabel">Traffic</span>
                    {bridge.log.length ? (
                      <span className="traffic">
                        {bridge.log.map((n, i) => (
                          <span className={n.down ? "in" : "out"} key={i}>
                            <span>{new Date(n.at).toLocaleTimeString()}</span>
                            <span>{n.down ? "in ←" : "out →"}</span>
                            <span>{full(bridge.device, n.topic)}</span>
                            <span>{n.payload}</span>
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="dim">Nothing yet.</span>
                    )}
                  </span>,
                  <Scope
                    key={net.board}
                    ports={net.ports}
                    live={live}
                    history={samples.current}
                  />,
                  <Pair p={p} edit={edit} />,
                  model ? (
                    <span>
                      {guide && guide + "\n\n"}
                      {model.name} · Behavioral C++{"\n"}Use D numbers for GPIO.
                      The Blink lab drives D{model.example}. Hover over pins for
                      aliases. Header positions are schematic. Run uses virtual
                      GPIO, I²C, SPI, sensors, actuators and supported radios.
                      Use Network for radio controls. Firmware ZIP compiles your
                      sketch with the native board core.
                    </span>
                  ) : guide ? (
                    <span>{guide}</span>
                  ) : (
                    <Guide
                      lesson={lesson}
                      p={p}
                      net={net}
                      live={live}
                      history={samples.current}
                    />
                  ),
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
