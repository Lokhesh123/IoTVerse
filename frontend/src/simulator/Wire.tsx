import { BaseEdge, getBezierPath, type EdgeProps } from "@xyflow/react";
export function Wire(props: EdgeProps) {
  const { id, style, data, sourceX, sourceY, targetX, targetY } = props;
  const bends = data?.bends as { x: number; y: number }[] | undefined;
  const path = bends?.length
    ? "M" +
      sourceX +
      "," +
      sourceY +
      bends.map((b) => " L" + b.x + "," + b.y).join("") +
      " L" +
      targetX +
      "," +
      targetY
    : getBezierPath(props)[0];
  return <BaseEdge id={id} path={path} style={style} />;
}
export const edgeTypes = { default: Wire };
