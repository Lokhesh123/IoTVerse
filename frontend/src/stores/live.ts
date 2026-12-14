import { create } from "zustand";
import type { Frame } from "../simulator/engine/uno";
export const empty: Frame = { values: {}, outputs: [], serial: "", ms: 0 };
export const useLive = create<Frame>(() => empty);
