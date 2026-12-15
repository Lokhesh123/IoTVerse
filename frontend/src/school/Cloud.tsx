import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as PE,
} from "react";
import {
  Activity,
  BellRing,
  Check,
  Copy,
  Cpu,
  Database,
  GripVertical,
  LayoutDashboard,
  Pencil,
  Plus,
  Radio,
  Save,
  Trash2,
  Workflow,
  X,
  Zap,
  CircuitBoard,
} from "lucide-react";
import { api, type Device, type Me } from "./api";
import { connect, url, type Client } from "../net/mqtt";
import { full, device as slug, leaf } from "../net/wire";
import { sample, type Project } from "../model";
import { WidgetBody, type Point } from "./cloud/Widgets";
import {
  BOX,
  COLORS,
  COLS,
  OPS,
  PIN,
  TEMPLATES,
  fits,
  nextPin,
  parse,
  place,
  problems,
  rows,
  rule,
  sketch,
  stream,
  widget,
  type Dashboard,
  type Rule,
  type Stream,
  type Widget,
  type WidgetType,
} from "./cloud/model";
import "./cloud/cloud.css";

type Latest = { pin: string; value: string; source: string; age: number };
type Event = { id: number; title: string; level: string; created_at: string };
type State = {
  dashboard: string | null;
  latest: Latest[];
  seen: number | null;
  events: Event[];
};
type Line = { t: number; text: string; out: boolean };
const ROW = 64,
  GAP = 12;
const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function Cloud({
  me,
  refresh,
  open,
}: {
  me: Me;
  refresh: () => Promise<void>;
  open?: (p: Project) => void;
}) {
  const [id, pick] = useState(me.devices[0]?.id ?? 0),
    [creating, create] = useState(me.devices.length === 0),
    [key, secret] = useState(""),
    [error, fail] = useState("");
  const d = me.devices.find((x) => x.id === id) ?? me.devices[0];
  return (
    <div className="cloud">
      <aside className="devices">
        <div className="head">
          <small>Devices · {me.devices.length}</small>
          <button
            className="primary"
            onClick={() => create(true)}
            aria-label="New device"
          >
            <Plus />
          </button>
        </div>
        {me.devices.map((x) => (
          <button
            key={x.id}
            className={"dev" + (x.id === d?.id && !creating ? " active" : "")}
            onClick={() => (pick(x.id), create(false))}
          >
            <i>
              <Cpu />
            </i>
            <span>
              <strong>{x.title}</strong>
              <small>iotverse/{slug(x.title)}</small>
            </span>
          </button>
        ))}
        {!me.devices.length && <p className="dim">No devices yet.</p>}
      </aside>
      <div className="stage">
        {key && (
          <div className="keybox" aria-live="polite">
            <div>
              <strong>Device key, shown once</strong>
              <code>{key}</code>
              <small>
                Send it as X-Device-Key to POST /api/school/send. Only its hash
                is stored.
              </small>
            </div>
            <button onClick={() => navigator.clipboard?.writeText(key)}>
              <Copy /> Copy
            </button>
            <button onClick={() => secret("")}>Hide key</button>
          </div>
        )}
        {creating || !d ? (
          <NewDevice
            cancel={me.devices.length ? () => create(false) : undefined}
            error={error}
            submit={async (title, template) => {
              try {
                const r = await api<{ key: string }>("devices", { title });
                const fresh = await api<Me>("me");
                const made = fresh.devices.find((x) => x.title === title);
                if (made)
                  await api("cloud/" + made.id, {
                    dashboard: TEMPLATES[template].make(),
                  });
                await refresh();
                secret(r.key);
                fail("");
                if (made) pick(made.id);
                create(false);
              } catch (e) {
                fail(err(e));
              }
            }}
          />
        ) : (
          <Console
            key={d.id}
            d={d}
            open={open}
            removed={async () => {
              await refresh();
              pick(me.devices.find((x) => x.id !== d.id)?.id ?? 0);
            }}
          />
        )}
      </div>
    </div>
  );
}

function NewDevice({
  submit,
  cancel,
  error,
}: {
  submit: (title: string, template: string) => void;
  cancel?: () => void;
  error: string;
}) {
  const [template, choose] = useState("climate");
  return (
    <form
      className="panel newdev"
      onSubmit={(e) => {
        e.preventDefault();
        submit(String(new FormData(e.currentTarget).get("title")), template);
      }}
    >
      <h3>New device</h3>
      <p className="dim">
        A device is a name on the broker. Pick a template to start with
        datastreams, a dashboard and automations you can edit afterwards.
      </p>
      <input
        name="title"
        placeholder="Device name"
        required
        maxLength={24}
        pattern="[a-z0-9-]+"
        title="Use lowercase letters, digits or hyphens"
      />
      <div className="templates" role="radiogroup" aria-label="Template">
        {Object.entries(TEMPLATES).map(([k, t]) => (
          <button
            type="button"
            role="radio"
            aria-checked={k === template}
            key={k}
            className={k === template ? "on" : ""}
            onClick={() => choose(k)}
          >
            <strong>{t.label}</strong>
            <small>{t.hint}</small>
          </button>
        ))}
      </div>
      <div className="row">
        <button className="primary">Register device</button>
        {cancel && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <p className="dim">
        Tip: name it bench to pair with the Cloud messaging lab in the
        simulator.
      </p>
    </form>
  );
}

const TABS = [
  ["Dashboard", LayoutDashboard],
  ["Datastreams", Database],
  ["Automations", Workflow],
  ["Events", BellRing],
  ["Device info", Cpu],
] as const;

function Console({
  d,
  open,
  removed,
}: {
  d: Device;
  open?: (p: Project) => void;
  removed: () => Promise<void>;
}) {
  const board = slug(d.title),
    base = "cloud/" + d.id;
  const [tab, go] = useState<(typeof TABS)[number][0]>("Dashboard");
  const [dash, setDash] = useState<Dashboard | null>(null),
    [saved, mark] = useState("");
  const [editing, edit] = useState(false),
    [chosen, choose] = useState(""),
    [error, fail] = useState("");
  const [values, setValues] = useState<
    Record<string, { value: string; at: number }>
  >({});
  const [history, setHistory] = useState<Record<string, Point[]>>({});
  const [lines, setLines] = useState<Record<string, Line[]>>({});
  const [events, setEvents] = useState<Event[]>([]);
  const [seenAt, see] = useState(0);
  const [up, status] = useState(false);
  const [toasts, toast] = useState<{ id: number; text: string }[]>([]);
  const [stray, setStray] = useState<string[]>([]);
  const [, tick] = useState(0);
  const client = useRef<Client | null>(null);
  const echo = useRef<Record<string, string[]>>({});
  const pending = useRef<
    Record<string, { v: string; t: number; timer?: number }>
  >({});
  const live = useRef(dash);
  live.current = dash;
  const now = useRef(values);
  now.current = values;
  const loaded = useRef(new Set<string>());

  const dirty = !!dash && JSON.stringify(dash) !== saved;
  const streams = dash?.datastreams ?? [];
  const byPin = useMemo(
    () => Object.fromEntries(streams.map((s) => [s.pin, s])),
    [streams],
  );

  function record(pin: string, value: string, out = false, at = Date.now()) {
    setValues((v) => ({ ...v, [pin]: { value, at } }));
    if (Number.isFinite(+value) && value.trim() !== "")
      setHistory((h) => ({
        ...h,
        [pin]: [...(h[pin] ?? []), { t: at, v: +value }].slice(-1000),
      }));
    setLines((l) => ({
      ...l,
      [pin]: [...(l[pin] ?? []), { t: at, text: value, out }].slice(-200),
    }));
  }
  function publish(pin: string, value: string) {
    if (!client.current) return;
    (echo.current[pin] ??= []).push(value);
    client.current.publish(full(board, pin), value);
  }
  function say(text: string) {
    const id = Math.random();
    toast((t) => [...t.slice(-3), { id, text }]);
    setTimeout(() => toast((t) => t.filter((x) => x.id !== id)), 6000);
  }
  async function write(pin: string, value: string, fromDevice = false) {
    if (!fromDevice) {
      record(pin, value, true);
      publish(pin, value);
    }
    try {
      const r = await api<{
        actions: { pin: string; value: string }[];
        events: string[];
      }>(base + "/write", { pin, value, device: fromDevice });
      for (const a of r.actions) {
        record(a.pin, a.value);
        publish(a.pin, a.value);
      }
      r.events.forEach(say);
      if (r.actions.length || r.events.length) void poll();
    } catch (e) {
      fail(err(e));
    }
  }
  // Device data is stored at most once a second per datastream, always ending
  // on the newest value.
  function forward(pin: string, v: string) {
    const p = (pending.current[pin] ??= { v, t: 0 });
    p.v = v;
    if (p.timer) return;
    p.timer = window.setTimeout(
      () => {
        p.timer = undefined;
        p.t = Date.now();
        void write(pin, p.v, true);
      },
      Math.max(0, 1000 - (Date.now() - p.t)),
    );
  }
  async function poll(first = false) {
    try {
      const s = await api<State>(base);
      setEvents(s.events);
      if (s.seen !== null) see((x) => Math.max(x, Date.now() - s.seen! * 1000));
      if (first) {
        let parsed = parse(s.dashboard);
        if (!parsed) {
          // Devices registered before the console get the climate template.
          parsed = TEMPLATES.climate.make();
          await api(base, { dashboard: parsed });
        }
        setDash(parsed);
        mark(JSON.stringify(parsed));
      }
      // Values written over HTTP or by automations reach the page here.
      // Several may have arrived since the last poll, so charts re-read history.
      for (const l of s.latest) {
        const at = Date.now() - l.age * 1000,
          cur = now.current[l.pin];
        if (cur && cur.at >= at - 1500) continue;
        if (loaded.current.has(l.pin)) {
          setValues((v) => ({ ...v, [l.pin]: { value: l.value, at } }));
          fetchHistory(l.pin);
        } else record(l.pin, l.value, false, at);
      }
    } catch (e) {
      fail(err(e));
    }
  }
  useEffect(() => {
    void poll(true);
    const t = setInterval(() => {
      void poll();
      tick((n) => n + 1);
    }, 5000);
    const c = connect(url(), {
      onStatus: (s) => status(s),
      onMessage: ({ topic, payload }) => {
        const pin = leaf(board, topic);
        if (pin.includes("/")) return;
        const mine = echo.current[pin];
        const i = mine?.indexOf(payload) ?? -1;
        if (i >= 0) {
          mine!.splice(i, 1);
          return;
        }
        record(pin, payload);
        see(Date.now());
        if (live.current?.datastreams.some((s) => s.pin === pin))
          forward(pin, payload);
        else
          setStray((s) => (s.includes(pin) || s.length > 8 ? s : [...s, pin]));
      },
    });
    c.subscribe(full(board, "#"));
    client.current = c;
    return () => {
      clearInterval(t);
      c.close();
      client.current = null;
      Object.values(pending.current).forEach((p) => clearTimeout(p.timer));
    };
  }, []);
  // History for every chart and terminal, fetched once per datastream.
  useEffect(() => {
    for (const w of dash?.widgets ?? [])
      if (
        (w.type === "chart" || w.type === "terminal") &&
        !loaded.current.has(w.pin) &&
        byPin[w.pin]
      )
        fetchHistory(w.pin);
  }, [dash?.widgets]);

  function fetchHistory(pin: string) {
    loaded.current.add(pin);
    api<{ value: string; created_at: string }[]>(
      base + "/history?pin=" + encodeURIComponent(pin),
    ).then(
      (rows) => {
        const old = rows
          .reverse()
          .map((r) => ({
            t: new Date(r.created_at).getTime(),
            value: r.value,
          }));
        const end = old.length ? old[old.length - 1].t : 0;
        setHistory((h) => ({
          ...h,
          [pin]: [
            ...old
              .filter((r) => Number.isFinite(+r.value))
              .map((r) => ({ t: r.t, v: +r.value })),
            ...(h[pin] ?? []).filter((x) => x.t > end + 500),
          ].slice(-1000),
        }));
        setLines((l) => ({
          ...l,
          [pin]: [
            ...old.map((r) => ({ t: r.t, text: r.value, out: false })),
            ...(l[pin] ?? []).filter((x) => x.t > end + 500),
          ].slice(-200),
        }));
      },
      () => loaded.current.delete(pin),
    );
  }
  async function save() {
    if (!dash) return;
    try {
      await api(base, { dashboard: dash });
      mark(JSON.stringify(dash));
      fail("");
      say("Saved. Automations use the new rules from the next reading.");
    } catch (e) {
      fail(err(e));
    }
  }
  const change = (f: (d: Dashboard) => Dashboard) =>
    setDash((x) => (x ? f(x) : x));
  const online = Date.now() - seenAt < 30000;
  if (!dash)
    return (
      <div className="panel">
        <p className="dim">Loading {d.title}…</p>
        {error && <p className="error">{error}</p>}
      </div>
    );
  const issues = problems(dash);
  return (
    <div className="console-cloud">
      <div className="devhead">
        <div>
          <h2>{d.title}</h2>
          <span className={"pill " + (online ? "ok" : "")}>
            <span className="dot" />
            {online
              ? "Online"
              : seenAt
                ? "Offline · last seen " + ago(seenAt)
                : "Never connected"}
          </span>
          <span className={"pill " + (up ? "ok" : "")}>
            <Radio /> {up ? "Broker live" : "Broker connecting…"}
          </span>
        </div>
        <div className="row">
          {dirty && (
            <button className="primary" onClick={save}>
              <Save /> Save changes
            </button>
          )}
          {tab === "Dashboard" && (
            <button
              className={editing ? "primary" : ""}
              onClick={() => {
                if (editing && dirty) void save();
                edit(!editing);
                choose("");
              }}
            >
              {editing ? <Check /> : <Pencil />}
              {editing ? "Done" : "Edit dashboard"}
            </button>
          )}
        </div>
      </div>
      <nav className="tabs">
        {TABS.map(([name, Icon]) => (
          <button
            key={name}
            className={tab === name ? "active" : ""}
            aria-label={name}
            onClick={() => (go(name), edit(false))}
          >
            <Icon />
            {name}
            {name === "Events" && events.some((e) => e.level === "alert") && (
              <b className="count">
                {events.filter((e) => e.level === "alert").length}
              </b>
            )}
          </button>
        ))}
      </nav>
      {error && (
        <p className="error" onClick={() => fail("")}>
          {error}
        </p>
      )}
      {tab === "Dashboard" && (
        <Board
          dash={dash}
          change={change}
          editing={editing}
          chosen={chosen}
          choose={choose}
          values={values}
          history={history}
          lines={lines}
          write={(pin, v) => void write(pin, v)}
          byPin={byPin}
        />
      )}
      {tab === "Datastreams" && (
        <Streams dash={dash} change={change} values={values} stray={stray} />
      )}
      {tab === "Automations" && <Rules dash={dash} change={change} />}
      {tab === "Events" && (
        <Events
          events={events}
          clear={async () => {
            await api(base + "/clear", {});
            void poll();
          }}
        />
      )}
      {tab === "Device info" && (
        <Info
          d={d}
          dash={dash}
          open={open}
          remove={async () => {
            if (!confirm("Delete " + d.title + " with all its data and rules?"))
              return;
            try {
              await api(base + "/remove", {});
              await removed();
            } catch (e) {
              fail(err(e));
            }
          }}
        />
      )}
      {issues.length > 0 && tab !== "Device info" && (
        <ul className="issues">
          {issues.slice(0, 4).map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <BellRing /> {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function ago(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60
    ? s + " s ago"
    : s < 3600
      ? Math.round(s / 60) + " min ago"
      : new Date(t).toLocaleString();
}

// ---- dashboard -----------------------------------------------------------
type BoardProps = {
  dash: Dashboard;
  change: (f: (d: Dashboard) => Dashboard) => void;
  editing: boolean;
  chosen: string;
  choose: (id: string) => void;
  values: Record<string, { value: string; at: number }>;
  history: Record<string, Point[]>;
  lines: Record<string, Line[]>;
  write: (pin: string, v: string) => void;
  byPin: Record<string, Stream>;
};
function Board(p: BoardProps) {
  const { dash, change, editing, chosen, choose } = p;
  const grid = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const pitch = () => {
    const width = grid.current?.clientWidth ?? 1200;
    return { x: (width - GAP * (COLS - 1)) / COLS + GAP, y: ROW + GAP };
  };
  function add(type: WidgetType, at?: { x: number; y: number }) {
    const b = BOX[type];
    const others = dash.widgets;
    const spot =
      at && fits({ ...at, w: b.w, h: b.h }, others)
        ? at
        : place(b.w, b.h, others);
    const wantText = type === "terminal";
    let s = dash.datastreams.find((x) => (x.type === "string") === wantText);
    const streams = [...dash.datastreams];
    if (!s) {
      s = wantText
        ? stream(nextPin(streams), "Terminal", "string")
        : stream(
            nextPin(streams),
            b.label,
            type === "switch" || type === "button" || type === "led"
              ? "int"
              : "double",
            0,
            type === "switch" || type === "button" || type === "led" ? 1 : 100,
          );
      streams.push(s);
    }
    const w = widget(
      type,
      s.pin,
      spot,
      b.label,
      COLORS[dash.widgets.length % COLORS.length],
    );
    change((d) => ({ ...d, datastreams: streams, widgets: [...d.widgets, w] }));
    choose(w.id);
  }
  function drag(e: PE, w: Widget, mode: "move" | "size") {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    choose(w.id);
    const start = { x: e.clientX, y: e.clientY },
      { x: px, y: py } = pitch(),
      b = BOX[w.type];
    const others = dash.widgets.filter((o) => o.id !== w.id);
    let last = { x: w.x, y: w.y, w: w.w, h: w.h };
    const move = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - start.x) / px),
        dy = Math.round((ev.clientY - start.y) / py);
      const next =
        mode === "move"
          ? {
              ...last,
              x: Math.max(0, Math.min(COLS - w.w, w.x + dx)),
              y: Math.max(0, w.y + dy),
            }
          : {
              ...last,
              w: Math.max(b.mw, Math.min(COLS - w.x, w.w + dx)),
              h: Math.max(b.mh, Math.min(12, w.h + dy)),
            };
      if (fits(next, others) && JSON.stringify(next) !== JSON.stringify(last)) {
        last = next;
        change((d) => ({
          ...d,
          widgets: d.widgets.map((o) =>
            o.id === w.id ? { ...o, ...next } : o,
          ),
        }));
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  const cell = (e: DragEvent) => {
    const r = grid.current!.getBoundingClientRect(),
      { x: px, y: py } = pitch();
    return {
      x: Math.max(0, Math.floor((e.clientX - r.left) / px)),
      y: Math.max(0, Math.floor((e.clientY - r.top) / py)),
    };
  };
  const sel = dash.widgets.find((w) => w.id === chosen);
  const height = rows(dash.widgets) + (editing ? 3 : 0);
  return (
    <div className={"boardwrap" + (editing ? " editing" : "")}>
      {editing && (
        <aside className="box">
          <small>Widget box</small>
          {(["Controls", "Displays"] as const).map((g) => (
            <div key={g}>
              <h4>{g}</h4>
              {(Object.keys(BOX) as WidgetType[])
                .filter((t) => BOX[t].group === g)
                .map((t) => (
                  <button
                    key={t}
                    draggable
                    title={BOX[t].hint}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("application/x-widget", t)
                    }
                    onClick={() => add(t)}
                  >
                    <Mini type={t} />
                    {BOX[t].label}
                  </button>
                ))}
            </div>
          ))}
          <p className="dim">
            Click or drag onto the grid. Drag a tile to move it, its corner to
            resize.
          </p>
        </aside>
      )}
      <div
        ref={grid}
        className="grid"
        style={{ gridTemplateRows: `repeat(${height}, ${ROW}px)` }}
        onPointerDown={() => editing && choose("")}
        onDragOver={(e) => {
          if (
            !editing ||
            !e.dataTransfer.types.includes("application/x-widget")
          )
            return;
          e.preventDefault();
          const c = cell(e);
          setGhost({ ...c, w: 3, h: 2 });
        }}
        onDragLeave={() => setGhost(null)}
        onDrop={(e) => {
          const t = e.dataTransfer.getData(
            "application/x-widget",
          ) as WidgetType;
          setGhost(null);
          if (!editing || !BOX[t]) return;
          e.preventDefault();
          add(t, cell(e));
        }}
      >
        {editing && (
          <div className="cells" style={{ gridRow: `1 / span ${height}` }} />
        )}
        {ghost && (
          <div
            className="ghost"
            style={{
              gridColumn: `${ghost.x + 1} / span ${ghost.w}`,
              gridRow: `${ghost.y + 1} / span ${ghost.h}`,
            }}
          />
        )}
        {dash.widgets.map((w) => (
          <div
            key={w.id}
            className={"tile" + (w.id === chosen ? " chosen" : "")}
            style={{
              gridColumn: `${w.x + 1} / span ${w.w}`,
              gridRow: `${w.y + 1} / span ${w.h}`,
              ["--c" as string]: w.color,
            }}
            onPointerDown={(e) => drag(e, w, "move")}
          >
            <div className="thead">
              {editing && <GripVertical className="grip" />}
              <span>{w.title}</span>
              <small>{w.pin}</small>
            </div>
            <WidgetBody
              w={w}
              s={p.byPin[w.pin]}
              value={p.values[w.pin]?.value}
              history={p.history[w.pin] ?? []}
              lines={p.lines[w.pin] ?? []}
              write={(v) => p.write(w.pin, v)}
              editing={editing}
            />
            {editing && (
              <span
                className="resize"
                onPointerDown={(e) => drag(e, w, "size")}
                aria-label="Resize"
              />
            )}
          </div>
        ))}
        {!dash.widgets.length && (
          <div
            className="blank"
            style={{ gridColumn: "1 / -1", gridRow: "1 / span 3" }}
          >
            <LayoutDashboard />
            <p>
              {editing
                ? "Click a widget in the box to add it."
                : "This dashboard is empty. Select Edit dashboard to add widgets."}
            </p>
          </div>
        )}
      </div>
      {editing && sel && (
        <Settings
          w={sel}
          dash={dash}
          change={change}
          close={() => choose("")}
        />
      )}
    </div>
  );
}

function Mini({ type }: { type: WidgetType }) {
  const glyph: Record<WidgetType, string> = {
    switch: "⏻",
    button: "◉",
    slider: "⎯●",
    stepper: "±",
    segment: "▤",
    gauge: "◠",
    value: "42",
    led: "●",
    chart: "∿",
    terminal: ">_",
  };
  return <span className="mini">{glyph[type]}</span>;
}

function Settings({
  w,
  dash,
  change,
  close,
}: {
  w: Widget;
  dash: Dashboard;
  change: BoardProps["change"];
  close: () => void;
}) {
  const set = (patch: Partial<Widget>) =>
    change((d) => ({
      ...d,
      widgets: d.widgets.map((o) => (o.id === w.id ? { ...o, ...patch } : o)),
    }));
  const b = BOX[w.type];
  return (
    <aside className="settings">
      <div className="head">
        <strong>{b.label} settings</strong>
        <button aria-label="Close settings" onClick={close}>
          <X />
        </button>
      </div>
      <label>
        Title
        <input
          value={w.title}
          maxLength={40}
          onChange={(e) => set({ title: e.target.value })}
        />
      </label>
      <label>
        Datastream
        <select
          aria-label="Datastream"
          value={w.pin}
          onChange={(e) => set({ pin: e.target.value })}
        >
          {dash.datastreams.map((s) => (
            <option key={s.pin} value={s.pin}>
              {s.pin} · {s.name}
            </option>
          ))}
        </select>
      </label>
      {(w.type === "switch" || w.type === "button") && (
        <div className="pair">
          <label>
            On value
            <input
              value={w.on ?? "1"}
              maxLength={16}
              onChange={(e) => set({ on: e.target.value })}
            />
          </label>
          <label>
            Off value
            <input
              value={w.off ?? "0"}
              maxLength={16}
              onChange={(e) => set({ off: e.target.value })}
            />
          </label>
        </div>
      )}
      {w.type === "stepper" && (
        <label>
          Step
          <input
            type="number"
            value={w.step ?? 1}
            min={0}
            step="any"
            onChange={(e) => set({ step: +e.target.value || 1 })}
          />
        </label>
      )}
      {w.type === "segment" && (
        <label>
          Options, comma separated (sends 0, 1, 2…)
          <input
            value={w.options ?? ""}
            onChange={(e) => set({ options: e.target.value })}
          />
        </label>
      )}
      {w.type === "chart" && (
        <label>
          Points shown
          <input
            type="number"
            min={10}
            max={1000}
            value={w.points ?? 120}
            onChange={(e) =>
              set({ points: Math.max(10, Math.min(1000, +e.target.value)) })
            }
          />
        </label>
      )}
      <div className="swatches" role="radiogroup" aria-label="Color">
        {COLORS.map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={c === w.color}
            aria-label={c}
            style={{ background: c }}
            className={c === w.color ? "on" : ""}
            onClick={() => set({ color: c })}
          />
        ))}
      </div>
      <div className="pair">
        <label>
          Width
          <input
            type="number"
            min={b.mw}
            max={COLS}
            value={w.w}
            onChange={(e) =>
              set({ w: Math.max(b.mw, Math.min(COLS - w.x, +e.target.value)) })
            }
          />
        </label>
        <label>
          Height
          <input
            type="number"
            min={b.mh}
            max={12}
            value={w.h}
            onChange={(e) =>
              set({ h: Math.max(b.mh, Math.min(12, +e.target.value)) })
            }
          />
        </label>
      </div>
      <div className="row">
        <button
          onClick={() =>
            change((d) => {
              const spot = place(w.w, w.h, d.widgets);
              return {
                ...d,
                widgets: [
                  ...d.widgets,
                  { ...w, id: Math.random().toString(36).slice(2, 9), ...spot },
                ],
              };
            })
          }
        >
          <Copy /> Duplicate
        </button>
        <button
          className="danger"
          onClick={() => {
            change((d) => ({
              ...d,
              widgets: d.widgets.filter((o) => o.id !== w.id),
            }));
            close();
          }}
        >
          <Trash2 /> Delete
        </button>
      </div>
      <p className="dim">{b.hint}.</p>
    </aside>
  );
}

// ---- datastreams -----------------------------------------------------------
function Streams({
  dash,
  change,
  values,
  stray,
}: {
  dash: Dashboard;
  change: BoardProps["change"];
  values: BoardProps["values"];
  stray: string[];
}) {
  const set = (pin: string, patch: Partial<Stream>) =>
    change((d) => ({
      ...d,
      datastreams: d.datastreams.map((s) =>
        s.pin === pin ? { ...s, ...patch } : s,
      ),
    }));
  function rename(from: string, to: string) {
    if (from === to) return true;
    if (!PIN.test(to) || dash.datastreams.some((s) => s.pin === to))
      return false;
    const swap = (p: string) => (p === from ? to : p);
    change((d) => ({
      datastreams: d.datastreams.map((s) =>
        s.pin === from ? { ...s, pin: to } : s,
      ),
      widgets: d.widgets.map((w) => ({ ...w, pin: swap(w.pin) })),
      automations: d.automations.map((r) => ({
        ...r,
        pin: swap(r.pin),
        target: swap(r.target),
      })),
    }));
    return true;
  }
  const used = (pin: string) =>
    dash.widgets.filter((w) => w.pin === pin).length +
    dash.automations.filter((r) => r.pin === pin || r.target === pin).length;
  return (
    <div className="panel">
      <div className="heading">
        <div>
          <h3>Datastreams</h3>
          <p className="dim">
            Each datastream is a virtual pin: the MQTT leaf topic the sketch
            publishes or subscribes to. Widgets and automations bind to pins.
          </p>
        </div>
        <button
          className="primary"
          onClick={() =>
            change((d) => ({
              ...d,
              datastreams: [
                ...d.datastreams,
                stream(nextPin(d.datastreams), "New datastream"),
              ],
            }))
          }
          disabled={dash.datastreams.length >= 32}
        >
          <Plus /> Datastream
        </button>
      </div>
      <div className="table">
        <div className="tr th">
          <span>Pin</span>
          <span>Name</span>
          <span>Type</span>
          <span>Min</span>
          <span>Max</span>
          <span>Unit</span>
          <span>Decimals</span>
          <span>Latest</span>
          <span />
        </div>
        {dash.datastreams.map((s) => (
          <div className="tr" key={s.pin}>
            <input
              aria-label="Pin"
              defaultValue={s.pin}
              className="mono"
              onBlur={(e) => {
                if (!rename(s.pin, e.target.value.trim())) {
                  alert(
                    "Pins use letters, digits, _ or -, at most 16, and must be unique.",
                  );
                  e.target.value = s.pin;
                }
              }}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
            <input
              aria-label="Name"
              value={s.name}
              maxLength={32}
              onChange={(e) => set(s.pin, { name: e.target.value })}
            />
            <select
              aria-label="Type"
              value={s.type}
              onChange={(e) =>
                set(s.pin, { type: e.target.value as Stream["type"] })
              }
            >
              <option value="int">Integer</option>
              <option value="double">Decimal</option>
              <option value="string">Text</option>
            </select>
            <input
              aria-label="Min"
              type="number"
              value={s.min}
              disabled={s.type === "string"}
              onChange={(e) => set(s.pin, { min: +e.target.value })}
            />
            <input
              aria-label="Max"
              type="number"
              value={s.max}
              disabled={s.type === "string"}
              onChange={(e) => set(s.pin, { max: +e.target.value })}
            />
            <input
              aria-label="Unit"
              value={s.unit}
              maxLength={8}
              onChange={(e) => set(s.pin, { unit: e.target.value })}
            />
            <input
              aria-label="Decimals"
              type="number"
              min={0}
              max={6}
              value={s.decimals}
              disabled={s.type !== "double"}
              onChange={(e) =>
                set(s.pin, {
                  decimals: Math.max(0, Math.min(6, +e.target.value)),
                })
              }
            />
            <span className="mono">{values[s.pin]?.value ?? "—"}</span>
            <button
              aria-label={"Delete " + s.pin}
              title={
                used(s.pin)
                  ? `Used by ${used(s.pin)} widget(s) or rule(s)`
                  : "Delete"
              }
              onClick={() => {
                if (
                  used(s.pin) &&
                  !confirm(
                    `${s.pin} is used by ${used(s.pin)} widget(s) or rule(s). Delete them too?`,
                  )
                )
                  return;
                change((d) => ({
                  datastreams: d.datastreams.filter((x) => x.pin !== s.pin),
                  widgets: d.widgets.filter((w) => w.pin !== s.pin),
                  automations: d.automations.filter(
                    (r) => r.pin !== s.pin && r.target !== s.pin,
                  ),
                }));
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      {stray.filter(
        (t) => !dash.datastreams.some((s) => s.pin === t) && PIN.test(t),
      ).length > 0 && (
        <div className="discover">
          <Activity />
          <span>The board is publishing topics with no datastream:</span>
          {stray
            .filter(
              (t) => !dash.datastreams.some((s) => s.pin === t) && PIN.test(t),
            )
            .map((t) => (
              <button
                key={t}
                onClick={() =>
                  change((d) => ({
                    ...d,
                    datastreams: [...d.datastreams, stream(t, t)],
                  }))
                }
              >
                <Plus /> {t}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

// ---- automations -----------------------------------------------------------
function Rules({
  dash,
  change,
}: {
  dash: Dashboard;
  change: BoardProps["change"];
}) {
  const set = (id: string, patch: Partial<Rule>) =>
    change((d) => ({
      ...d,
      automations: d.automations.map((r) =>
        r.id === id ? { ...r, ...patch } : r,
      ),
    }));
  const pins = dash.datastreams;
  const pinSelect = (
    value: string,
    on: (v: string) => void,
    label: string,
    none?: string,
  ) => (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => on(e.target.value)}
    >
      {none !== undefined && <option value="">{none}</option>}
      {pins.map((s) => (
        <option key={s.pin} value={s.pin}>
          {s.name} ({s.pin})
        </option>
      ))}
    </select>
  );
  return (
    <div className="panel">
      <div className="heading">
        <div>
          <h3>Automations</h3>
          <p className="dim">
            The platform checks every new value. A rule fires once when its
            condition becomes true and again only after it has been false. Set
            actions are sent back to the board; {"{value}"} in a notification is
            replaced with the reading.
          </p>
        </div>
        <button
          className="primary"
          disabled={!pins.length || dash.automations.length >= 24}
          onClick={() =>
            change((d) => ({
              ...d,
              automations: [
                ...d.automations,
                rule(pins[0].pin, pins[1]?.pin ?? ""),
              ],
            }))
          }
        >
          <Plus /> Automation
        </button>
      </div>
      {!dash.automations.length && <p className="dim">No automations yet.</p>}
      {dash.automations.map((r) => (
        <div key={r.id} className={"rule" + (r.enabled ? "" : " off")}>
          <div className="rulehead">
            <Zap />
            <input
              aria-label="Rule name"
              value={r.name}
              maxLength={40}
              onChange={(e) => set(r.id, { name: e.target.value })}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) => set(r.id, { enabled: e.target.checked })}
              />{" "}
              Enabled
            </label>
            <button
              aria-label={"Delete " + r.name}
              onClick={() =>
                change((d) => ({
                  ...d,
                  automations: d.automations.filter((x) => x.id !== r.id),
                }))
              }
            >
              <Trash2 />
            </button>
          </div>
          <div className="sentence">
            <b>When</b>
            {pinSelect(r.pin, (v) => set(r.id, { pin: v }), "When datastream")}
            <select
              aria-label="Condition"
              value={r.op}
              onChange={(e) => set(r.id, { op: e.target.value as Rule["op"] })}
            >
              {OPS.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <input
              aria-label="Compare value"
              value={r.value}
              maxLength={32}
              onChange={(e) => set(r.id, { value: e.target.value })}
            />
          </div>
          <div className="sentence">
            <b>Then set</b>
            {pinSelect(
              r.target,
              (v) => set(r.id, { target: v }),
              "Target datastream",
              "nothing",
            )}
            {r.target && (
              <>
                <b>to</b>
                <input
                  aria-label="Set value"
                  value={r.set}
                  maxLength={32}
                  onChange={(e) => set(r.id, { set: e.target.value })}
                />
              </>
            )}
          </div>
          <div className="sentence">
            <b>and notify</b>
            <input
              aria-label="Notification"
              className="wide"
              placeholder="Optional message, e.g. Too hot: {value} °C"
              value={r.notify}
              maxLength={120}
              onChange={(e) => set(r.id, { notify: e.target.value })}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Events({ events, clear }: { events: Event[]; clear: () => void }) {
  return (
    <div className="panel">
      <div className="heading">
        <div>
          <h3>Events</h3>
          <p className="dim">
            Automation runs and notifications, newest first.
          </p>
        </div>
        {events.length > 0 && <button onClick={clear}>Clear</button>}
      </div>
      {!events.length && <p className="dim">Nothing has happened yet.</p>}
      <ol className="timeline">
        {events.map((e) => (
          <li key={e.id} className={e.level}>
            {e.level === "alert" ? <BellRing /> : <Zap />}
            <span>{e.title}</span>
            <time>{new Date(e.created_at).toLocaleString()}</time>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Info({
  d,
  dash,
  open,
  remove,
}: {
  d: Device;
  dash: Dashboard;
  open?: (p: Project) => void;
  remove: () => void;
}) {
  const board = slug(d.title);
  const code = sketch(board, dash);
  const first = dash.datastreams[0]?.pin ?? "V0";
  const host = location.origin;
  return (
    <div className="panel info">
      <h3>Connect {d.title}</h3>
      <div className="facts">
        <span>Broker topic</span>
        <code>{full(board, "<pin>")}</code>
        <span>Device key</span>
        <code>Shown once at registration · stored as a hash</code>
        <span>Datastreams</span>
        <code>{dash.datastreams.map((s) => s.pin).join(", ") || "none"}</code>
      </div>
      <h4>1 · Firmware for the simulator</h4>
      <p className="dim">
        Generated from this dashboard: pins with controls or automation targets
        are subscribed, the rest are published every second.
      </p>
      <pre className="code">{code}</pre>
      <div className="row">
        <button onClick={() => navigator.clipboard?.writeText(code)}>
          <Copy /> Copy sketch
        </button>
        {open && (
          <button
            className="primary"
            onClick={() =>
              open({
                ...sample(3),
                name: d.title + " firmware",
                code,
                files: undefined,
              })
            }
          >
            <CircuitBoard /> Open in simulator
          </button>
        )}
      </div>
      <h4>2 · Any MQTT client</h4>
      <pre className="code">{`mosquitto_sub -h 127.0.0.1 -t '${full(board, "#")}' -v\nmosquitto_pub -h 127.0.0.1 -t ${full(board, first)} -m 1`}</pre>
      <h4>3 · HTTP with the device key</h4>
      <pre className="code">{`curl -X POST ${host}/api/school/send \\\n  -H "X-Device-Key: <key>" -H "Content-Type: application/json" \\\n  -d '{"pin":"${first}","value":"21.5"}'`}</pre>
      <div className="dangerzone">
        <div>
          <strong>Delete device</strong>
          <p className="dim">Removes its dashboard, history and events.</p>
        </div>
        <button className="danger" onClick={remove}>
          <Trash2 /> Delete
        </button>
      </div>
    </div>
  );
}
