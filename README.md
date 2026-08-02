# Energy Metering — LoRaWAN Smart Meter

ESP32-C6 reads an OR-WE-515 energy meter via Modbus RTU and transmits the data over LoRaWAN (Class C) using a RAK3172 module. A relay on GPIO22 can be toggled remotely via downlink.

---

## Hardware

| Component | Purpose |
|---|---|
| ESP32-C6-DevKitC-1 | Main MCU (Arduino framework, 8 MB flash) |
| RAK3172 (RUI 4.1.0) | LoRaWAN module on UART1, Class C |
| OR-WE-515 | Single-phase energy meter via RS-485 (Modbus RTU) |
| Relay (GPIO22) | Active LOW — LOW=ON, HIGH=OFF |

### Pinout

| Signal | ESP32-C6 GPIO | Connected to |
|---|---|---|
| LoRa TX | 5 (Serial1 TX) | RAK3172 RX |
| LoRa RX | 4 (Serial1 RX) | RAK3172 TX |
| LoRa Reset | 15 | RAK3172 RESET (active low) |
| Modbus TX | 3 (SoftwareSerial) | RS-485 converter |
| Modbus RX | 2 (SoftwareSerial) | RS-485 converter |
| Relay | 22 | Relay module |
| USB Serial | ttyACM0 (CH340, UART0) | Debug output (Serial0) |
| USB-JTAG | ttyACM1 | Flashing only (esptool) |

---

## Communication

### LoRaWAN (RAK3172 — RUI 4.1.0)

- OTAA join with `AT+JOIN`
- Class C (continuous listening)
- Unconfirmed uplinks (`AT+CFM=0`)
- Network mode: `AT+NWM=1` (LoRaWAN; note: opposite of RUI3)
- Events prefixed with `+EVT:` (e.g. `+EVT:JOINED`, `+EVT:RX_C:...`)

### Modbus (OR-WE-515)

- 9600 baud, 8E1, slave ID 1
- 9 holding registers read each cycle:

| Index | Register | Size | Parameter | Scale | Unit |
|---|---|---|---|---|---|
| 0 | `0x130` | 1 word | Grid Frequency | 0.01 | Hz |
| 1 | `0x131` | 1 word | Voltage L1 | 0.01 | V |
| 2 | `0x139` | 2 words | Current L1 | 0.001 | A |
| 3 | `0x140` | 2 words | Active Power L1 | 0.001 | kW |
| 4 | `0x148` | 2 words | Reactive Power L1 | 0.001 | kVAr |
| 5 | `0x150` | 2 words | Apparent Power L1 | 0.001 | kVA |
| 6 | `0x158` | 1 word | Power Factor L1 | 0.001 | — |
| 7 | `0xA000` | 2 words | Total Active Energy | 0.01 | kWh |
| 8 | `0xA01E` | 2 words | Total Reactive Energy | — | kVArh |

---

## Payload Format

28-byte CayenneLPP (type `0x02` — Analog Input) sent on LoRaWAN port 1.

| Channel | Parameter | CayenneLPP type | Resolution | Encoded as |
|---|---|---|---|---|
| 1 | Voltage | `0x02` Analog In | 0.01 V | `regs[1]` |
| 2 | Current | `0x02` Analog In | 0.01 A | `regs[2] / 10` |
| 3 | Active Power | `0x02` Analog In | 0.01 kW | `regs[3] / 10` |
| 4 | Frequency | `0x02` Analog In | 0.01 Hz | `regs[0]` |
| 5 | Power Factor | `0x02` Analog In | 0.01 | `regs[6] / 10` |
| 6 | Total Energy | `0x02` Analog In | 0.1 kWh | `regs[7] / 10` |
| 7 | Reactive Power | `0x02` Analog In | 0.01 kVAr | `regs[4] / 10` |
| 8 | Meter health (failed regs) | `0x02` Analog In | 0.01 | `meterReadFail * 100` |

> **Note:** If a Modbus register read fails, the last known-good value is kept
> (instead of being zeroed) so the uplink always carries energy parameters.
> Channel 8 reports how many of the 9 registers failed on that cycle (0 = all good).

### TTN / ChirpStack — CayenneLPP decoder (built-in)

Select **Payload Formatters → Uplink → CayenneLPP** in the console.

Output:
```json
{
  "analog_in_1": 240.81,
  "analog_in_2": 10.53,
  "analog_in_3": 2.53,
  "analog_in_4": 49.98,
  "analog_in_5": 0.99,
  "analog_in_6": 4.41,
  "analog_in_7": 0.01
}
```

### TTN — Custom JavaScript formatter (with named fields)

Select **Payload Formatters → Uplink → Custom JavaScript formatter** and paste:

```javascript
function decodeUplink(input) {
  var bytes = input.bytes;
  var decoded = {};
  for (var i = 0; i + 3 < bytes.length; i += 4) {
    var ch = bytes[i];
    if (bytes[i+1] !== 0x02) continue;
    var v = (bytes[i+2] << 8) | bytes[i+3];
    if (v > 32767) v -= 65536;
    switch (ch) {
      case 1: decoded.voltage_V          = (v * 0.01).toFixed(2);  break;
      case 2: decoded.current_A          = (v * 0.01).toFixed(3);  break;
      case 3: decoded.active_power_kW    = (v * 0.01).toFixed(3);  break;
      case 4: decoded.frequency_Hz       = (v * 0.01).toFixed(2);  break;
      case 5: decoded.power_factor       = (v * 0.01).toFixed(3);  break;
      case 6: decoded.energy_kWh         = (v * 0.1).toFixed(2);   break;
      case 7: decoded.reactive_power_kVAr = (v * 0.01).toFixed(3); break;
      case 8: decoded.meter_regs_failed  = (v * 0.01).toFixed(0);   break;
    }
  }
  return { data: decoded };
}
```

Output:
```json
{
  "voltage_V": 240.81,
  "current_A": 10.530,
  "active_power_kW": 2.530,
  "frequency_Hz": 49.98,
  "power_factor": 0.990,
  "energy_kWh": 4.41,
  "reactive_power_kVAr": 0.010
}
```

---

## Downlink — Relay Control

Send a byte to LoRaWAN port 1:

| Payload (hex) | Action |
|---|---|
| `01` | Relay ON (GPIO22 LOW) |
| `00` | Relay OFF (GPIO22 HIGH) |

The MCU catches downlinks two ways:
1. **Post-send window** — listens for 18 s after each uplink via `rk_recvData()`
2. **Async loop** — non-blocking serial line reader (`checkLoRaAsync()`) catches `+EVT:RX_C:...` events every ~100 ms between send cycles

---

## Build & Flash

```bash
pio run --environment esp32c6 -t upload
```

Debug output on `/dev/ttyACM0` (CH340 on UART0, `Serial0`) at 115200 baud.
`upload_port` is `/dev/ttyACM1` (USB-Serial-JTAG); `monitor_port` is `/dev/ttyACM0`.

> Note: `Serial` on this pioarduino C6 core maps to the USB-Serial-JTAG CDC,
> which esptool needs for flashing and must not be held open. Firmware uses
> `Serial0` (UART0/CH340) for debug output, keeping the JTAG port free for
> uploads (opening ttyACM1 wedges the JTAG until a USB replug).

### PlatformIO requirements

- **platform**: `espressif32@55.3.35` (pioarduino fork)
- **framework**: Arduino
- **lib_deps**: `ModbusMaster`, `espsoftwareserial`
- **build_flags**: `-DARDUINO_USB_CDC_ON_BOOT=1` (USB serial output)

---

## Project Structure

```
lib/RAK3172/            RAK3172 RUI4 AT command library
  ├── RAK3172.h
  └── RAK3172.cpp
src/
  └── main.cpp          Application entry point
platformio.ini          Build configuration
boards/                 Custom board definitions
```

---

## Timing

| Event | Interval |
|---|---|
| First meter reading | 1 minute after boot/join |
| Subsequent readings | every 5 minutes |
| Send retry (after a failed attempt) | 60 s |
| Module reset | after 2 consecutive failed send attempts |
| Join re-check (while joined) | every 5 minutes |
| Join re-check (while not joined) | every 30 seconds |
| Post-send listen | 18 s |
| Async downlink poll | ~100 ms |

> **Note:** A send only counts as successful when the module reports `+EVT:TX_DONE`
> (the actual air-time transmission). `OK` alone means the command was accepted;
> if `TX_DONE` never arrives, the send is retried, then the module is reset and
> re-joined. The 5-minute cycle keeps the uplink inside the EU868 1% duty cycle
> even at SF12 (32-byte payload ≈ 1.5 s airtime ≈ 150 s off-air).

> **Note:** This RAK3172's RUI 4.1.0 firmware answers `AT+NJS=?` in echo-style
> format (`AT+NJS=0`/`AT+NJS=1`), which the library's `rk_recvData()` would
> discard (it drops lines starting with `AT`). `checkAndRejoin()` therefore
> parses raw lines via `rk_recvLine()` (`readNJSStatus()`), so a joined module
> is detected correctly and no rejoin is issued every cycle.
>
> **Cadence:** uplink slots are anchored when each slot *starts*
> (`nextTxAt = millis() + TX_INTERVAL_MS` before the meter read and TX), so the
> meter-read duration, the 18 s listen window, and join checks never shift the
> interval — consecutive uplinks leave the radio exactly 5 minutes apart.
> Failed sends retry after 60 s; after a module reset + rejoin the first uplink
> goes out within 60 s, then resumes the fixed 5-minute cadence. Join checks are
> deferred whenever an uplink is due, so they can never delay a scheduled send.

---

## Troubleshooting

**No uplinks after a successful first send (module wedged)**

If the RAK3172 stops responding entirely (serial shows `FW version: (no response)`
and `Join status: (no response)`), the module's firmware has wedged.

- The firmware now resets the module **automatically**: after 2 consecutive failed
  sends, `resetModule()` pulses the RAK3172 **RESET pin (GPIO15, active low)**,
  re-initializes the UART, and re-joins. No manual power cycle is needed.
- Note: GPIO15 is a strapping pin on the ESP32-C6, so the RAK3172's RESET must
  stay HIGH during boot. The module's internal pull-up normally ensures this;
  if the module ever fails to boot, add a 10k pull-up to 3V3 on the RESET line.
