import { useConfig } from "../school/config";
import { BoardPicker } from "./BoardPicker";
import { extended, controller, boards, type BoardKey } from "./boards";
import { modules, isModule, moduleNames } from "./catalog";
import { edgeTypes } from "./Wire";
import { useUpdateNodeInternals, Panel } from "@xyflow/react";
import { colors } from "../model";
import { Pins, pinName } from "./Pins";
import { useHistory } from "./history";
import { Undo2, Redo2, RotateCw, Copy, Maximize, Trash2 } from "lucide-react";
import { useState, useEffect, useRef, createContext, useContext } from "react";
import {
  ReactFlow,
  Handle,
  Position,
  ConnectionMode,
  Background,
  Controls,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import { Art, size, point } from "../components/Art";
import {
  names,
  pins,
  part,
  type Part,
  type Project,
  type Kind,
} from "../model";
import { useBridge, useLive } from "../stores/live";
const Input = createContext<
  (id: string, v: number, field?: "humidity" | "value") => void
>(() => {});
function Device({
  id,
  data: {
    kind: k,
    value,
    humidity = 50,
    angle = 0,
    color = "Red",
    label,
    ohms = 220,
  },
  selected,
}: NodeProps<Part>) {
  const set = useContext(Input),
    { values: v, outputs, parts, screens } = useLive(),
    linked = useBridge((s) => s.up);
  const refresh = useUpdateNodeInternals();
  useEffect(() => refresh(id), [angle, id, refresh, k]);
  const glass = useRef<HTMLCanvasElement | null>(null);
  const reading = parts[id] ?? 0,
    screen = screens[id];
  // The lamp means something different on each part: a broker link, a measured
  // pulse, a tone, or the pin it sits on.
  const [width, height] = size[k],
    on =
      k === "wifi"
        ? Number(linked)
        : k === "servo"
          ? reading >= 0
            ? reading / 180
            : -1
          : k === "buzzer"
            ? Number(reading > 0)
            : v[
                extended(k) ? (boards[k].led ?? "") : controller(k) ? "D13" : id
              ] || 0;
  // 8192 pixels is too many for SVG at frame rate, so the panel gets a canvas.
  useEffect(() => {
    const board = glass.current;
    if (k !== "oled" || !board) return;
    const brush = board.getContext("2d");
    if (!brush) return;
    const image = brush.createImageData(128, 64);
    // GDDRAM packs eight rows into one byte, so a page holds y 0-7, 8-15 and so on.
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 128; x++) {
        const lit = ((screen?.[(y >> 3) * 128 + x] ?? 0) >> (y & 7)) & 1;
        image.data.set(
          lit ? [226, 245, 255, 255] : [5, 7, 12, 255],
          (y * 128 + x) * 4,
        );
      }
    brush.putImageData(image, 0, 0);
  }, [k, screen]);
  return (
    <div
      style={{
        width: angle % 180 ? height : width,
        height: angle % 180 ? width : height,
      }}
    >
      <div
        className={"device " + (selected ? "chosen" : "")}
        style={{
          width,
          height,
          top: angle % 180 ? (width - height) / 2 : 0,
          left: angle % 180 ? (height - width) / 2 : 0,
          transform: "rotate(" + angle + "deg)",
        }}
        data-kind={k}
        data-brightness={on}
      >
        <div
          style={{
            width,
            height,
            filter: k === "led" ? colors[color] : "none",
          }}
        >
          <Art
            k={k}
            on={on}
            value={
              k === "stepper"
                ? reading
                : k === "buzzer"
                  ? Math.round(reading)
                  : value
            }
            ohms={ohms}
            rgb={["R", "G", "B"].map((c) => v[id + ":" + c] ?? 0)}
            screen={
              k === "seven"
                ? "abcdefg".split("").map((ch) => v[id + ":" + ch] ?? 0)
                : screen
            }
          />
        </div>
        <Pins kind={k} angle={angle} />
        {(label || k === "res") && (
          <span className="partCaption">
            {label} {k === "res" ? ohms + " Ω" : ""}
          </span>
        )}
        {k === "oled" && (
          <canvas className="glass" ref={glass} width="128" height="64" />
        )}
        {k === "button" && (
          <button
            className="press nodrag"
            aria-label="Hold button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              set(id, 1);
            }}
            onLostPointerCapture={() => set(id, 0)}
            onKeyDown={(e) => {
              if (e.key === " ") set(id, 1);
            }}
            onKeyUp={() => set(id, 0)}
          />
        )}
        {isModule(k) && (
          <>
            {modules[k][1] === "digital" && (
              <button
                className="nodrag dial"
                style={{ background: "var(--panel)" }}
                onClick={() => set(id, value ? 0 : 100)}
              >
                Toggle {value ? "off" : "on"}
              </button>
            )}
            {["analog", "echo", "dht"].includes(modules[k][1]) && (
              <input
                className="nodrag dial"
                aria-label={moduleNames[k]}
                type="range"
                max={modules[k][1] === "dht" ? 50 : 100}
                value={value}
                onChange={(e) => set(id, +e.target.value)}
              />
            )}
            {modules[k][1] === "dht" && (
              <label
                className="nodrag dial"
                style={{ top: "118%", fontSize: 11 }}
              >
                {humidity}% RH
                <input
                  aria-label="Humidity"
                  type="range"
                  style={{ width: 84 }}
                  value={humidity}
                  onChange={(e) => set(id, +e.target.value, "humidity")}
                />
              </label>
            )}
          </>
        )}
        {k === "lm75" && (
          <input
            className="nodrag dial"
            aria-label="Temperature"
            type="range"
            value={value}
            onChange={(e) => set(id, +e.target.value)}
          />
        )}
        {k === "pot" && (
          <input
            className="nodrag dial"
            aria-label="Potentiometer"
            type="range"
            value={value}
            onChange={(e) => set(id, +e.target.value)}
          />
        )}
        {pins[k].map((p, i) => {
          const [left, top] = point(k, i);
          const gpio = controller(k) && /^[AD]/.test(p);
          const input = gpio && !outputs.includes(p);
          return (
            <Handle
              type="source"
              key={p}
              id={p}
              aria-label={pinName(k, p)}
              title={
                gpio && p in v
                  ? `${pinName(k, p)} · ${input ? "Input" : "Output"} · ${Math.round(v[p] * 100)}% high`
                  : pinName(k, p)
              }
              position={
                [Position.Top, Position.Right, Position.Bottom, Position.Left][
                  ((k === "res" || k === "button"
                    ? i === 0
                      ? 3
                      : 1
                    : top < height / 2
                      ? 0
                      : 2) +
                    angle / 90) %
                    4
                ]
              }
              style={{
                left,
                top,
                transform: "translate(-50%,-50%)",
                background:
                  controller(k) && v[p]
                    ? input
                      ? "#06b6d4"
                      : "#facc15"
                    : "#19253b",
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
const nodeTypes = { part: Device };
export function Canvas({
  blink,
  p,
  edit,
}: {
  blink: (k: BoardKey, lab?: string) => void;
  p: Project;
  edit: (f: (p: Project) => Project) => void;
}) {
  const config = useConfig((s) => s.components);
  const [flow, setFlow] = useState<ReactFlowInstance<Part>>(),
    [q, search] = useState(""),
    [color, setColor] = useState("#2563eb");
  const wire = p.edges.find((e) => e.selected);
  const [routing, route] = useState("");
  const history = useHistory(p, edit);
  const selected = p.nodes.find((n) => n.selected);
  function patch(data: Partial<Part["data"]>) {
    edit((p) => ({
      ...p,
      nodes: p.nodes.map((n) =>
        n.id === selected?.id ? { ...n, data: { ...n.data, ...data } } : n,
      ),
    }));
  }
  function duplicate() {
    if (!selected) return;
    const copy = part(
      selected.data.kind,
      selected.position.x + 40,
      selected.position.y + 40,
      selected.data.kind + "-" + crypto.randomUUID().slice(0, 6),
    );
    edit((p) => ({
      ...p,
      nodes: [
        ...p.nodes.map((n) => ({ ...n, selected: false })),
        { ...copy, data: selected.data, selected: true },
      ],
    }));
  }
  const current = p.nodes.find((n) => controller(n.data.kind));
  const active = current?.data.kind;
  useEffect(() => {
    if (!flow || !active || !extended(active)) return;
    const frame = requestAnimationFrame(
      () => void flow.fitView({ maxZoom: 1.25, padding: 0.18 }),
    );
    return () => cancelAnimationFrame(frame);
  }, [flow, active]);
  function choose(k: BoardKey) {
    if (!current) return add(k);
    const allowed = (pin?: string | null) => pins[k].includes(pin ?? "");
    const edges = p.edges.filter(
      (e) =>
        (e.source !== current.id || allowed(e.sourceHandle)) &&
        (e.target !== current.id || allowed(e.targetHandle)),
    );
    if (
      edges.length !== p.edges.length &&
      !confirm(
        "This board lacks pins used by " +
          (p.edges.length - edges.length) +
          " wire(s). Remove those wires and keep your sketch?",
      )
    )
      return;
    edit((prev) => ({
      ...prev,
      edges,
      nodes: prev.nodes.map((n) =>
        n.id === current.id
          ? { ...part(k, n.position.x, n.position.y, n.id), selected: true }
          : n,
      ),
    }));
  }
  function add(k: Kind, pos = { x: 260, y: 220 }) {
    if (!(k in names)) return;
    edit((p) => ({
      ...p,
      nodes: [
        ...p.nodes,
        part(k, pos.x, pos.y, k + "-" + crypto.randomUUID().slice(0, 5)),
      ],
    }));
  }
  return (
    <Input.Provider
      value={(id, value, field = "value") =>
        edit((p) => ({
          ...p,
          nodes: p.nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, [field]: value } } : n,
          ),
        }))
      }
    >
      <aside className="library">
        <h3>Components</h3>
        <input
          type="search"
          placeholder="Search parts or boards"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <BoardPicker
          active={active && extended(active) ? active : undefined}
          query={q}
          replace={!!current}
          choose={choose}
          blink={blink}
        />
        {(Object.keys(names) as Kind[])
          .filter((k) => !extended(k) && !config[k]?.hidden)
          .filter((k) =>
            (names[k] + " " + (config[k]?.label ?? ""))
              .toLowerCase()
              .includes(q.toLowerCase()),
          )
          .map((k) => (
            <button
              key={k}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("application/iot", k)}
              onClick={() => add(k)}
            >
              <Art k={k} />
              {config[k]?.label || names[k]}
            </button>
          ))}
        <label>
          Wire{" "}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <p>
          Drag parts onto the grid. Drag between pins to wire. Select and press
          Delete to remove.
        </p>
      </aside>
      <div
        className="gridbox"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(
            e.dataTransfer.getData("application/iot") as Kind,
            flow?.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
          );
        }}
      >
        <ReactFlow<Part>
          nodes={p.nodes}
          edges={p.edges}
          edgeTypes={edgeTypes}
          onPaneClick={(e) => {
            if (!wire || routing !== wire.id || !flow) return;
            const bend = flow.screenToFlowPosition({
              x: e.clientX,
              y: e.clientY,
            });
            edit((p) => ({
              ...p,
              edges: p.edges.map((w) =>
                w.id === wire.id
                  ? {
                      ...w,
                      data: {
                        bends: [
                          ...(Array.isArray(w.data?.bends) ? w.data.bends : []),
                          bend,
                        ],
                      },
                    }
                  : w,
              ),
            }));
            route("");
          }}
          nodeTypes={nodeTypes}
          onInit={setFlow}
          fitView
          fitViewOptions={{ maxZoom: 1.25, padding: 0.22 }}
          connectionMode={ConnectionMode.Loose}
          snapToGrid
          snapGrid={[10, 10]}
          deleteKeyCode={["Delete", "Backspace"]}
          onNodesChange={(changes) =>
            edit((p) => ({ ...p, nodes: applyNodeChanges(changes, p.nodes) }))
          }
          onEdgesChange={(changes) =>
            edit((p) => ({ ...p, edges: applyEdgeChanges(changes, p.edges) }))
          }
          onConnect={(c) =>
            edit((p) => ({
              ...p,
              edges: addEdge(
                { ...c, style: { stroke: color, strokeWidth: 3 } },
                p.edges,
              ),
            }))
          }
        >
          <Panel position="top-left" className="actions">
            <button
              title="Undo circuit change"
              disabled={!history.undo}
              onClick={() => history.move(-1)}
            >
              <Undo2 />
            </button>
            <button
              title="Redo circuit change"
              disabled={!history.redo}
              onClick={() => history.move(1)}
            >
              <Redo2 />
            </button>
            <button
              title="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              <Maximize />
            </button>
            {selected && (
              <>
                <button
                  title="Rotate 90 degrees"
                  onClick={() =>
                    patch({ angle: ((selected.data.angle ?? 0) + 90) % 360 })
                  }
                >
                  <RotateCw />
                </button>
                <button
                  title="Duplicate"
                  disabled={controller(selected.data.kind)}
                  onClick={duplicate}
                >
                  <Copy />
                </button>
                <button
                  title="Delete selection"
                  onClick={() =>
                    flow?.deleteElements({
                      nodes: p.nodes.filter((n) => n.selected),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </>
            )}
          </Panel>
          {wire && !selected && (
            <Panel position="top-right" className="actions props">
              <button onClick={() => route(routing === wire.id ? "" : wire.id)}>
                {routing === wire.id ? "Click grid to place bend" : "Add bend"}
              </button>
              <button
                disabled={!wire.data?.bends}
                onClick={() =>
                  edit((p) => ({
                    ...p,
                    edges: p.edges.map((w) =>
                      w.id === wire.id ? { ...w, data: undefined } : w,
                    ),
                  }))
                }
              >
                Clear bends
              </button>
            </Panel>
          )}
          {selected && (
            <Panel position="top-right" className="actions props">
              <input
                aria-label="Part label"
                placeholder={names[selected.data.kind]}
                maxLength={32}
                value={selected.data.label ?? ""}
                onChange={(e) => patch({ label: e.target.value })}
              />
              {selected.data.kind === "res" && (
                <select
                  aria-label="Resistance"
                  value={selected.data.ohms ?? 220}
                  onChange={(e) => patch({ ohms: +e.target.value })}
                >
                  {[100, 220, 330, 470, 1000, 10000].map((r) => (
                    <option key={r} value={r}>
                      {r} Ω
                    </option>
                  ))}
                </select>
              )}
              {selected.data.kind === "led" && (
                <select
                  aria-label="LED color"
                  value={selected.data.color ?? "Red"}
                  onChange={(e) =>
                    patch({ color: e.target.value as keyof typeof colors })
                  }
                >
                  {Object.keys(colors).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
            </Panel>
          )}
          <Background gap={20} size={1.4} color="#94a3b888" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </Input.Provider>
  );
}
