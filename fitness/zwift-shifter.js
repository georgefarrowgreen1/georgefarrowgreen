// Zwift Click, Play and Ride controllers report buttons. They do not set
// trainer resistance. The Cog is a single sprocket with no radio. A press
// becomes one virtual-gear step; the ride already turns that step into an
// FTMS simulation load.

export const CLICK_SERVICE = "0000fc82-0000-1000-8000-00805f9b34fb";
export const PLAY_SERVICE = "00000001-19ca-4651-86e5-fa29dcdd09d1";
export const ASYNC_CHAR = "00000002-19ca-4651-86e5-fa29dcdd09d1";
export const RX_CHAR = "00000003-19ca-4651-86e5-fa29dcdd09d1";
// The Mac bridge addresses the same two characteristics with short ids.
export const MAC_SERVICE = 0xfc82;
export const MAC_NOTIFY = 0xfc02;
export const MAC_WRITE = 0xfc03;
export const RIDE_ON = new Uint8Array([0x52, 0x69, 0x64, 0x65, 0x4f, 0x6e]);

const PLUS = 1 << 12;
const EASIER = 1 << 5;

function readVarint(view, offset) {
  let value = 0, shift = 0, i = offset;
  while (i < view.byteLength && shift <= 28) {
    const byte = view.getUint8(i++);
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value: value >>> 0, next: i };
    shift += 7;
  }
  return null;
}

function fields(view) {
  if (!view?.byteLength) return null;
  const type = view.getUint8(0);
  const out = [];
  let i = 1;
  while (i < view.byteLength) {
    const key = readVarint(view, i);
    if (!key) return null;
    i = key.next;
    if ((key.value & 7) !== 0) return null;
    const body = readVarint(view, i);
    if (!body) return null;
    i = body.next;
    out.push([key.value >> 3, body.value]);
  }
  return { type, out };
}

// Click v1 sends 0x37: field 1 is +, field 2 is −, and 0 means held down.
// Click v2 sends 0x23: field 1 is a mask with every bit set until that
// button is held. + is bit 12. The paired easier button is bit 5.
export function zwiftButtons(view) {
  const message = fields(view);
  if (!message) return null;
  if (message.type === 0x37) {
    const plus = message.out.find(([field]) => field === 1);
    const minus = message.out.find(([field]) => field === 2);
    if (!plus || !minus) return null;
    return { plus: plus[1] === 0, minus: minus[1] === 0 };
  }
  if (message.type === 0x23) {
    const mask = message.out.find(([field]) => field === 1);
    if (!mask) return null;
    return { plus: (mask[1] & PLUS) === 0, minus: (mask[1] & EASIER) === 0 };
  }
  return null;
}

// One step on the press, nothing while the button stays down, and nothing
// if both arrive together.
export function zwiftShift(held, view) {
  const now = zwiftButtons(view);
  if (!now) return { held, delta: 0 };
  const plus = now.plus && !held?.plus;
  const minus = now.minus && !held?.minus;
  return { held: now, delta: plus === minus ? 0 : plus ? 1 : -1 };
}

export async function openZwiftShifter(bluetooth, { mac = false, onShift, onGone } = {}) {
  if (mac) {
    const device = await bluetooth.requestDevice({ filters: [{ services: [MAC_SERVICE] }] });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(MAC_SERVICE);
    const notify = await service.getCharacteristic(MAC_NOTIFY);
    let held = { plus: false, minus: false };
    const hear = event => {
      const step = zwiftShift(held, event.target.value);
      held = step.held;
      if (step.delta) onShift?.(step.delta);
    };
    notify.addEventListener("characteristicvaluechanged", hear);
    device.addEventListener("gattserverdisconnected", () => onGone?.());
    await notify.startNotifications();
    return { device, async stop() { notify.removeEventListener("characteristicvaluechanged", hear); device.gatt.disconnect(); } };
  }
  const device = await bluetooth.requestDevice({
    filters: [{ services: [CLICK_SERVICE] }, { services: [PLAY_SERVICE] }],
  });
  const server = await device.gatt.connect();
  let service;
  for (const id of [CLICK_SERVICE, PLAY_SERVICE]) {
    try { service = await server.getPrimaryService(id); break; } catch { /* The other service is the one this controller advertises. */ }
  }
  if (!service) throw Error("This controller did not offer its button service.");
  const rx = await service.getCharacteristic(RX_CHAR);
  const notify = await service.getCharacteristic(ASYNC_CHAR);
  if (rx.writeValueWithoutResponse) await rx.writeValueWithoutResponse(RIDE_ON);
  else await rx.writeValueWithResponse(RIDE_ON);
  let held = { plus: false, minus: false };
  const hear = event => {
    const step = zwiftShift(held, event.target.value);
    held = step.held;
    if (step.delta) onShift?.(step.delta);
  };
  notify.addEventListener("characteristicvaluechanged", hear);
  await notify.startNotifications();
  const stop = async () => {
    notify.removeEventListener("characteristicvaluechanged", hear);
    device.gatt.disconnect();
  };
  device.addEventListener("gattserverdisconnected", () => onGone?.());
  return { device, stop };
}
