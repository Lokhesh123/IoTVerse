import { uno } from "../engine/uno";
let device: ReturnType<typeof uno>, timer: number;
function tick() {
  const start = performance.now();
  postMessage(device.step());
  timer = self.setTimeout(tick, Math.max(0, 20 - (performance.now() - start)));
}
self.onmessage = ({ data }) => {
  if (data.net && !data.hex) {
    device.connect(data.net);
    return;
  }
  clearTimeout(timer);
  if (data.pause) return postMessage({ paused: true });
  if (data.hex) device = uno(data.hex, data.net);
  tick();
};
