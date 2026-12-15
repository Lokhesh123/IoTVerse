import type { Screen } from "./devices";
// Virtual PCF8574 backpack. Data on bits 4–7, enable on bit 2, RS on bit 0.
export function lcd(): Screen {
  const ram = new Uint8Array(32).fill(32);
  let previous = 0,
    upper = -1,
    cursor = 0,
    visible = true,
    four = false;
  return {
    address: 0x27,
    ram,
    lit: () => visible,
    start() {},
    stop() {},
    read: () => 255,
    write(value) {
      const latch = previous & 4 && !(value & 4);
      previous = value;
      if (!latch || value & 2) return true;
      const nibble = value >> 4;
      if (!four) {
        if (nibble === 2) four = true;
        return true;
      }
      if (upper < 0) {
        upper = nibble << 4;
        return true;
      }
      const data = upper | nibble;
      upper = -1;
      if (value & 1) {
        const i =
          cursor < 16 ? cursor : cursor >= 64 && cursor < 80 ? cursor - 48 : -1;
        if (i >= 0) ram[i] = data >= 32 && data <= 126 ? data : 32;
        cursor++;
      } else if (data & 128) cursor = data & 127;
      else if (data === 1) {
        ram.fill(32);
        cursor = 0;
      } else if (data === 2) cursor = 0;
      else if ((data & 248) === 8) visible = !!(data & 4);
      return true;
    },
  };
}
