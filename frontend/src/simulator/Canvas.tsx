import { useState, createContext, useContext } from "react";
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
import { useLive } from "../stores/live";
const Input = createContext<(id: string, v: number) => void>(() => {});
function Device({ id, data: { kind: k, value }, selected }: NodeProps<Part>) {
  const set = useContext(Input),
    { values: v, outputs } = useLive();
  const [width, height] = size[k],
    on = v[k === "uno" ? "D13" : id] || 0;
  return (
    <div
      className={"device " + (selected ? "chosen" : "")}
      style={{ width, height }}
      data-kind={k}
      data-brightness={on}
    >
      <Art k={k} on={on} value={value} />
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
        const gpio = k === "uno" && /^[AD]/.test(p);
        const input = gpio && !outputs.includes(p);
        return (
          <Handle
            type="source"
            key={p}
            id={p}
            title={
              gpio && p in v
                ? `${p} · ${input ? "Input" : "Output"} · ${Math.round(v[p] * 100)}% high`
                : p
            }
            position={top < height / 2 ? Position.Top : Position.Bottom}
            style={{
              left,
              top,
              transform: "translate(-50%,-50%)",
              background:
                k === "uno" && v[p]
                  ? input
                    ? "#06b6d4"
                    : "#facc15"
                  : "#19253b",
            }}
          />
        );
      })}
    </div>
  );
}
const nodeTypes = { part: Device };
export function Canvas({
  p,
  edit,
}: {
  p: Project;
  edit: (f: (p: Project) => Project) => void;
}) {
  const [flow, setFlow] = useState<ReactFlowInstance<Part>>(),
    [q, search] = useState(""),
    [color, setColor] = useState("#2563eb");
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
      value={(id, value) =>
        edit((p) => ({
          ...p,
          nodes: p.nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, value } } : n,
          ),
        }))
      }
    >
      <aside className="library">
        <h3>Components</h3>
        <input
          type="search"
          placeholder="Search parts"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {(Object.keys(names) as Kind[])
          .filter((k) => names[k].toLowerCase().includes(q.toLowerCase()))
          .map((k) => (
            <button
              key={k}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("application/iot", k)}
              onClick={() => add(k)}
            >
              <Art k={k} />
              {names[k]}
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
          <Background gap={20} size={1.4} color="#94a3b888" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </Input.Provider>
  );
}
