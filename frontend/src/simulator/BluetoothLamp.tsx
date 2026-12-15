import { useEffect, useRef, useState } from "react";
// Only access the lab service chosen by the user. No background scanning.
type Characteristic = EventTarget & {
  readValue(): Promise<DataView>;
  writeValueWithResponse(data: Uint8Array): Promise<void>;
};
type Gatt = {
  disconnect(): void;
  connect(): Promise<Gatt>;
  getPrimaryService(
    id: number,
  ): Promise<{ getCharacteristic(id: number): Promise<Characteristic> }>;
};
type Device = EventTarget & { name?: string; gatt: Gatt };
type Bluetooth = {
  requestDevice(options: {
    filters: { services: number[] }[];
  }): Promise<Device>;
};
export function BluetoothLamp() {
  const bluetooth = (navigator as Navigator & { bluetooth?: Bluetooth })
    .bluetooth;
  const device = useRef<Device | null>(null);
  const [lamp, setLamp] = useState<Characteristic>(),
    [label, setLabel] = useState(""),
    [busy, setBusy] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      device.current?.gatt.disconnect();
    };
  }, []);
  if (!bluetooth) return null;
  async function connect() {
    if (!bluetooth) return;
    setBusy(true);
    try {
      const target = await bluetooth.requestDevice({
        filters: [{ services: [0xffe0] }],
      });
      if (!active.current) return;
      device.current = target;
      target.addEventListener(
        "gattserverdisconnected",
        () => {
          if (device.current === target) {
            setLamp(undefined);
            setLabel("Disconnected");
          }
        },
        { once: true },
      );
      const gatt = await target.gatt.connect();
      if (!active.current) {
        gatt.disconnect();
        return;
      }
      const service = await gatt.getPrimaryService(0xffe0);
      const power = await service.getCharacteristic(0xffe1);
      setLamp(power);
      setLabel(target.name || "Connected");
    } catch (e) {
      device.current?.gatt.disconnect();
      setLabel(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function write(byte: number) {
    if (!lamp) return;
    setBusy(true);
    try {
      await lamp.writeValueWithResponse(Uint8Array.of(byte));
      setLabel("Read back " + (await lamp.readValue()).getUint8(0));
    } catch (e) {
      setLabel(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="block">
      Physical BLE lamp · FFE0 / FFE1{" "}
      {lamp ? (
        <>
          <button disabled={busy} onClick={() => write(1)}>
            On
          </button>
          <button disabled={busy} onClick={() => write(0)}>
            Off
          </button>
          <button onClick={() => device.current?.gatt.disconnect()}>
            Disconnect
          </button>
        </>
      ) : (
        <button disabled={busy} onClick={connect}>
          Choose device
        </button>
      )}
      {label}
      {"\n"}
    </span>
  );
}
