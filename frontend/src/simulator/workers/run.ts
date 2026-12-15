import { behavior } from "../engine/behavior";
import { extended } from "../boards";
import { uno } from "../engine/uno";
let device: ReturnType<typeof uno> | ReturnType<typeof behavior> | undefined,
  timer: number;
let speed = 1;
function tick() {
  const start = performance.now();
  postMessage(device!.step());
  timer = self.setTimeout(
    tick,
    Math.max(0, 20 / speed - (performance.now() - start)),
  );
}
self.onmessage = ({ data }) => {
  if (data.speed) {
    speed = data.speed;
    if (!data.hex) return;
  }
  if (data.net && !data.hex) {
    device?.connect(data.net);
    return;
  }
  if (data.peer) {
    if (device && "peer" in device) device.peer(data.peer);
    return;
  }
  if (data.online !== undefined) {
    if (device && "peer" in device) device.link(data.online);
    return;
  }
  if (data.deliver) {
    if (device && "deliver" in device)
      device.deliver(data.deliver.topic, data.deliver.payload);
    return;
  }
  if (data.link) {
    if (device && "link" in device) device.link();
    return;
  }
  clearTimeout(timer);
  if (data.pause) return postMessage({ paused: true });
  if (data.hex)
    device = extended(data.net.board)
      ? behavior(data.hex, data.net)
      : uno(data.hex, data.net);
  tick();
};
