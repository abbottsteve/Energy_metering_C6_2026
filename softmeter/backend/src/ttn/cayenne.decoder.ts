/**
 * CayenneLPP (MyDevices) decoder - fallback used when the TTN payload
 * formatter has not decoded the payload.
 *
 * Firmware channel map (src/main.cpp buildCayenneLPP, toLPP()):
 *   ch1 voltage         ANALOG 0.01 V   (reg 0x131 /100)
 *   ch2 current         ANALOG 0.01 A   (reg 0x139 /1000)
 *   ch3 power active    ANALOG 0.01 kW  (reg 0x140 /1000)
 *   ch4 frequency       ANALOG 0.01 Hz  (reg 0x130 /100)
 *   ch5 power factor    ANALOG 0.01     (reg 0x158 /10)
 *   ch6 energy import   ANALOG 0.1 kWh  (reg 0xA000 /10)
 *   ch7 power reactive  ANALOG 0.01 kVAr (reg 0x148 /10)
 *   ch8 meter health    ANALOG raw      (failed registers count)
 */

const LPP = {
  DIGITAL_INPUT: 0,
  DIGITAL_OUTPUT: 1,
  ANALOG_INPUT: 2,
  ANALOG_OUTPUT: 3,
  ILLUMINANCE: 101,
  PRESENCE: 102,
  TEMPERATURE: 103,
  HUMIDITY: 104,
  ACCELEROMETER: 113,
  BAROMETER: 115,
  VOLTAGE: 116,
  CURRENT: 117,
  POWER: 118,
  ENERGY: 131,
};

function toSigned16(hi: number, lo: number): number {
  const v = (hi << 8) | lo;
  return v >= 0x8000 ? v - 0x10000 : v;
}

export interface DecodedLpp {
  voltage: number;
  current: number;
  power_active: number;
  power_reactive: number;
  energy_import_kwh: number;
  frequency: number;
  power_factor: number;
  health: number;
}

export function decodeCayenneLpp(hex: string): DecodedLpp | null {
  if (!hex || hex.length % 2 !== 0) return null;
  const buf = Buffer.from(hex, 'hex');
  const out: Partial<DecodedLpp> = {};
  let i = 0;

  while (i + 3 <= buf.length) {
    const channel = buf[i];
    const type = buf[i + 1];
    const len = buf[i + 2];
    if (i + 3 + len > buf.length) break;
    const v = buf.subarray(i + 3, i + 3 + len);
    i += 3 + len;

    let value: number | undefined;
    switch (type) {
      case LPP.ANALOG_INPUT:
      case LPP.ANALOG_OUTPUT:
        if (len >= 2) value = toSigned16(v[0], v[1]) / 100;
        break;
      case LPP.POWER:
        if (len >= 2) value = toSigned16(v[0], v[1]) / 1000;
        break;
      case LPP.ENERGY:
        if (len >= 4) value = v.readUInt32BE(0) / 1000;
        break;
      case LPP.TEMPERATURE:
        if (len >= 2) value = toSigned16(v[0], v[1]) / 10;
        break;
      default:
        break;
    }
    if (value === undefined) continue;

    switch (channel) {
      case 1: out.voltage = value; break;              // 0.01 V
      case 2: out.current = value; break;              // 0.01 A
      case 3: out.power_active = value * 1000; break;  // 0.01 kW -> W
      case 4: out.frequency = value; break;            // 0.01 Hz
      case 5: out.power_factor = value; break;         // 0.01
      case 6: out.energy_import_kwh = value * 10; break; // 0.1 kWh
      case 7: out.power_reactive = value * 1000; break;  // 0.01 kVAr -> W
      case 8: out.health = value; break;               // failed registers
      default: break;
    }
  }

  if (Object.keys(out).length === 0) return null;
  return out as DecodedLpp;
}
