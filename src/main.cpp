#include <Arduino.h>
#include <ModbusMaster.h>
#include <SoftwareSerial.h>
#include <RAK3172.h>

#define RELAY_PIN 22
#define TX_PIN 3
#define RX_PIN 2
#define LORA_RX 4
#define LORA_TX 5
#define RAK_RESET_PIN 15

SoftwareSerial modbus(RX_PIN, TX_PIN);
ModbusMaster smartmeter;
RAK3172 RAKLoRa(Serial1, Serial0);

uint32_t regs[9];
uint16_t dev_registry[9][2] = {
  {0x130,1},{0x131,1},{0x139,2},{0x140,2},{0x148,2},{0x150,2},{0x158,1},{0xA000,2},{0xA01E,2}
};

bool relayState = false;
// Absolute deadline (millis) of the next uplink slot. Anchored when each slot
// starts, so meter-read time, the 18s listen window and join checks never
// shift the cadence: uplinks go out exactly TX_INTERVAL_MS apart.
unsigned long nextTxAt = 0;
unsigned long lastJoinCheck = 0;
bool moduleJoined = false;
enum { IDLE, SENDING, LISTENING } loraState = IDLE;
unsigned long sendStart = 0;
int sendRetries = 0;
#define MAX_SEND_RETRIES 2
// 5 min interval: EU868 duty-cycle safe for Class C even at SF12
// (32 B @ SF12 ~= 1.5 s airtime -> 150 s off-air per transmission).
#define TX_INTERVAL_MS 300000
#define SEND_RETRY_MS 60000
#define JOIN_CHECK_MS 300000
#define JOIN_RETRY_MS 30000

uint8_t meterReadFail = 0;
bool haveValidReading = false;

char *bytesToHex(uint8_t *buf, uint16_t len) {
  static char out[65];
  static const char hexdig[] = "0123456789abcdef";
  uint16_t p = 0;
  for (uint16_t i = 0; i < len && p < 64; i++) {
    out[p++] = hexdig[(buf[i] >> 4) & 0x0F];
    out[p++] = hexdig[buf[i] & 0x0F];
  }
  out[p] = '\0';
  return out;
}

int16_t toLPP(int32_t v) {
  if (v > 32767) return 32767;
  if (v < -32768) return -32768;
  return (int16_t)v;
}

void buildCayenneLPP(uint8_t *buf, uint16_t &len) {
  len = 0;
  // Ch1: Voltage (0x02 analog, 0.01V)
  int16_t v = toLPP(regs[1]);
  buf[len++] = 1; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch2: Current (0x02 analog, 0.01A)
  v = toLPP(regs[2] / 10);
  buf[len++] = 2; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch3: Active Power (0x02 analog, 0.01kW)
  v = toLPP(regs[3] / 10);
  buf[len++] = 3; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch4: Frequency (0x02 analog, 0.01Hz)
  v = toLPP(regs[0]);
  buf[len++] = 4; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch5: Power Factor (0x02 analog, 0.01)
  v = toLPP(regs[6] / 10);
  buf[len++] = 5; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch6: Total Energy (0x02 analog, 0.1kWh)
  v = toLPP(regs[7] / 10);
  buf[len++] = 6; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch7: Reactive Power (0x02 analog, 0.01kVAr)
  v = toLPP(regs[4] / 10);
  buf[len++] = 7; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch8: Meter health (0x02 analog, 0.01 -> number of failed registers)
  v = toLPP((int32_t)meterReadFail * 100);
  buf[len++] = 8; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
}

void handleDownlink(String data) {
  data.trim();
  if (data.length() == 0) return;
  while (data.length()) {
    int nl = data.indexOf('\n');
    String line = (nl >= 0) ? data.substring(0, nl) : data;
    data = (nl >= 0) ? data.substring(nl + 1) : "";
    line.trim();
    if (line.length() == 0) continue;
    if (line.startsWith("AT")) continue;

    Serial0.println("[LoRa] <- " + line);
    if (line.indexOf("RX_1") >= 0 || line.indexOf("RX_2") >= 0 || line.indexOf("RX_C") >= 0 || line.indexOf("RECV") >= 0) {
      Serial0.println("[LoRa] *** Downlink received ***");
      int lastColon = line.lastIndexOf(':');
      if (lastColon >= 0 && lastColon < line.length() - 1) {
        String hexData = line.substring(lastColon + 1);
        long val = strtol(hexData.c_str(), NULL, 16);
        if (val == 1) {
          relayState = true; digitalWrite(RELAY_PIN, LOW); Serial0.println("[Relay] +++ ON +++");
        } else if (val == 0) {
          relayState = false; digitalWrite(RELAY_PIN, HIGH); Serial0.println("[Relay] --- OFF ---");
        }
      }
    }
  }
}

void resetModule() {
  Serial0.println("[LoRa] +++ Resetting module +++");
  // Hardware reset via RAK3172 RESET pin (active low) - recovers even a dead UART
  digitalWrite(RAK_RESET_PIN, LOW);
  delay(100);
  digitalWrite(RAK_RESET_PIN, HIGH);
  // Re-initialize the UART driver - clears possible RX FIFO lockup
  Serial1.end();
  delay(100);
  Serial1.begin(115200, SERIAL_8N1, LORA_RX, LORA_TX);
  delay(3000);
  while (Serial1.available()) Serial1.read();
  moduleJoined = false;
  loraState = IDLE;
  sendRetries = 0;
  // Force an immediate join check on the next loop iteration instead of
  // waiting out the old (up to 5 minute) check interval.
  lastJoinCheck = 0;
  // First uplink within SEND_RETRY_MS after the reset + rejoin, so a
  // recovered module starts transmitting promptly on the new cadence.
  nextTxAt = millis() + SEND_RETRY_MS;
  RAKLoRa.rk_resetEchoOff();
}

void sendFail() {
  sendRetries++;
  if (sendRetries >= MAX_SEND_RETRIES) {
    Serial0.println("[LoRa] --- Max send retries reached, resetting module ---");
    resetModule();
  }
  // Retry quickly - don't wait the full TX_INTERVAL.
  nextTxAt = millis() + SEND_RETRY_MS;
  loraState = IDLE;
}

// RUI4 on RAK3172 responds to AT+NJS=? with "AT+NJS=<0|1>" (echo-style),
// which rk_recvData() discards (lines starting with "AT"). Read raw lines
// and match the value instead.
String readNJSStatus() {
  unsigned long t0 = millis();
  while (millis() - t0 < 1500) {
    String line = RAKLoRa.rk_recvLine(200);
    line.trim();
    if (line.indexOf("NJS=1") >= 0) return "NJS=1";
    if (line.indexOf("NJS=0") >= 0) return "NJS=0";
  }
  return "";
}

bool checkAndRejoin() {
  RAKLoRa.sendRawCommand("AT+NJS=?");
  String njs = readNJSStatus();
  Serial0.println("[LoRa] NJS#1=[" + njs + "]");
  if (njs.indexOf("NJS=1") >= 0) {
    if (!moduleJoined) {
      moduleJoined = true;
      Serial0.println("[LoRa] +++ Module is joined +++");
    }
    return true;
  }
  // Confirm with a second query before rejoining - one glitched response
  // must not tear down a healthy session.
  delay(200);
  RAKLoRa.sendRawCommand("AT+NJS=?");
  String njs2 = readNJSStatus();
  Serial0.println("[LoRa] NJS#2=[" + njs2 + "]");
  if (njs2.indexOf("NJS=1") >= 0) {
    moduleJoined = true;
    Serial0.println("[LoRa] +++ Module is joined (2nd check) +++");
    return true;
  }
  moduleJoined = false;
  Serial0.println("[LoRa] --- Module not joined, attempting rejoin ---");
  for (int attempt = 0; attempt < 2; attempt++) {
    RAKLoRa.sendRawCommand("AT+JOIN");
    for (int i = 0; i < 15; i++) {
      String evt = RAKLoRa.rk_recvData();
      delay(10);
      if (evt.length() == 0) continue;
      Serial0.println("[LoRa]  <- " + evt);
      if (evt.indexOf("JOINED") >= 0) {
        moduleJoined = true;
        Serial0.println("[LoRa] +++ Rejoin successful +++");
        return true;
      }
      if (evt.indexOf("JOIN_FAIL") >= 0 || evt.indexOf("ERROR") >= 0) break;
    }
    if (!moduleJoined) {
      Serial0.println("[LoRa] Rejoin attempt failed, resetting module...");
      resetModule();
      delay(2000);
    }
  }
  return moduleJoined;
}

void checkLoRaAsync() {
  while (Serial1.available()) {
    String line = RAKLoRa.rk_recvLine(10);
    line.trim();
    if (line.length() == 0) continue;
    if (line.startsWith("AT")) continue;
    // Skip command responses — only handle unsolicited downlinks
    if (line == "OK") continue;
    if (line.startsWith("ERROR")) continue;
    if (line.indexOf("TX_DONE") >= 0 || line.indexOf("TX_OK") >= 0 || line.indexOf("TX_FAIL") >= 0) continue;
    handleDownlink(line);
  }
}

void meter_reading() {
  meterReadFail = 0;
  for (uint8_t m = 0; m < 9; m++) {
    uint8_t result = smartmeter.readHoldingRegisters(dev_registry[m][0], dev_registry[m][1]);
    if (result == smartmeter.ku8MBSuccess) {
      if (dev_registry[m][1] == 2) {
        regs[m] = ((uint32_t)smartmeter.getResponseBuffer(0) << 16) | smartmeter.getResponseBuffer(1);
      } else {
        regs[m] = smartmeter.getResponseBuffer(0);
      }
      delay(500);
    } else {
      meterReadFail++;
      Serial0.printf("[MB] Reg 0x%03X fail: %02X\n", dev_registry[m][0], result);
      delay(1000);
    }
  }
  if (meterReadFail) {
    Serial0.printf("[MB] WARN: %u/9 registers failed - keeping last good values\n", meterReadFail);
  }
  // Send as soon as at least one register yields data. On partial reads the
  // last-known-good values are kept and channel 8 reports how many registers
  // failed. Only a completely dead bus on first boot delays the first uplink.
  if (meterReadFail < 9) haveValidReading = true;
  float f = regs[0]/100.0, v = regs[1]/100.0, a = regs[2]/1000.0;
  float pw = regs[3]/1000.0, pv = regs[4]/1000.0, pa = regs[5]/1000.0, pf = regs[6]/1000.0;
  float e = regs[7]/100.0;
  Serial0.printf("[MB] %.2fHz  %.1fV  %.3fA\n", f, v, a);
  Serial0.printf("[MB] P=%.3fkW  Q=%.3fkVAr  S=%.3fkVA  PF=%.3f\n", pw, pv, pa, pf);
  Serial0.printf("[MB] Energy=%.2fkWh\n", e);
}

void setup() {
  Serial0.begin(115200);
  delay(2000);
  Serial0.println("[Sys] Energy Meter v1.0");
  Serial0.println("[Sys] LoRaWAN Class: C, CFM: 0 (unconfirmed)");

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, HIGH);

  pinMode(RAK_RESET_PIN, OUTPUT);
  digitalWrite(RAK_RESET_PIN, HIGH);

  modbus.begin(9600, EspSoftwareSerial::SWSERIAL_8E1);
  smartmeter.begin(1, modbus);
  Serial0.println("[MB] Init OK");

  Serial1.begin(115200, SERIAL_8N1, LORA_RX, LORA_TX);
  delay(500);
  while (Serial1.available()) Serial1.read();

  RAKLoRa.sendRawCommand("AT+CFM=0");
  RAKLoRa.rk_recvData();
  RAKLoRa.sendRawCommand("AT+CLASS=C");
  RAKLoRa.rk_recvData();
  RAKLoRa.sendRawCommand("AT+ADR=0");
  RAKLoRa.rk_recvData();
  RAKLoRa.sendRawCommand("AT+CFM=?");
  String cfm = RAKLoRa.rk_recvData();
  Serial0.println("[LoRa] CFM confirmed: " + cfm);

  Serial0.println("[LoRa] Sending AT+VER=? ...");
  RAKLoRa.rk_getVersion();
  String ver = RAKLoRa.rk_recvData();
  Serial0.println("[LoRa] FW version: " + (ver.length() ? ver : "(no response)"));

  Serial0.println("[LoRa] Checking join status (AT+NJS=?) ...");
  RAKLoRa.sendRawCommand("AT+NJS=?");
  String njs = readNJSStatus();
  Serial0.println("[LoRa] Join status: [" + njs + "]");

  if (njs.indexOf("NJS=1") >= 0) {
    moduleJoined = true;
    Serial0.println("[LoRa] +++ Already joined LoRaWAN network +++");
  } else {
    Serial0.println("[LoRa] Not joined, starting join procedure...");
    for (int attempt = 0; attempt < 3 && !moduleJoined; attempt++) {
      Serial0.printf("[LoRa] Join attempt %d/3 (AT+JOIN)\n", attempt + 1);
      RAKLoRa.sendRawCommand("AT+JOIN");
      for (int i = 0; i < 30; i++) {
        String evt = RAKLoRa.rk_recvData();
        if (evt.length()) Serial0.println("[LoRa]  <- " + evt);
        if (evt.indexOf("JOINED") >= 0) { moduleJoined = true; break; }
        if (evt.indexOf("JOIN_FAIL") >= 0 || evt.indexOf("ERROR") >= 0) break;
      }
      if (!moduleJoined) {
        Serial0.println("[LoRa] Join attempt failed, retrying in 5s...");
        delay(5000);
      }
    }
    Serial0.println(moduleJoined ? "[LoRa] +++ Joined LoRaWAN network +++" : "[LoRa] --- Join failed ---");
  }

  nextTxAt = millis() + 60000;
  delay(2000);
  Serial0.println("[Sys] Ready - first reading in 1 minute");
}

void loop() {
  if (loraState == IDLE) {
    checkLoRaAsync();

    // Join check only while idle - never interrupt an active send cycle.
    // It is also skipped when an uplink is due, so a blocking NJS/join
    // exchange can never delay the scheduled send.
    bool joinDue = !lastJoinCheck || millis() - lastJoinCheck > (moduleJoined ? JOIN_CHECK_MS : JOIN_RETRY_MS);
    bool sendDue = !nextTxAt || millis() >= nextTxAt;
    if (joinDue && (!sendDue || !moduleJoined)) {
      lastJoinCheck = millis();
      checkAndRejoin();
    }

    if (!moduleJoined) {
      Serial0.println("[LoRa] --- Module not joined, skipping send ---");
      return;
    }
  }

  // State machine for send cycle
  switch (loraState) {
    case IDLE:
      if (nextTxAt && millis() < nextTxAt) return;
      // Anchor the next slot now (before the meter read and TX): consecutive
      // uplinks stay exactly TX_INTERVAL_MS apart regardless of how long the
      // read/listen took. A failed send overrides this via sendFail().
      nextTxAt = millis() + TX_INTERVAL_MS;
      sendStart = millis();
      Serial0.println("[Sys] Read meter");
      meter_reading();
      Serial0.printf("[Sys] Meter read took %ums, fail=%u\n", millis() - sendStart, meterReadFail);
      if (!haveValidReading) {
        Serial0.println("[Sys] No valid meter reading yet - skipping TX");
        nextTxAt = millis() + SEND_RETRY_MS;
        return;
      }
      {
        uint8_t lppBuf[32]; uint16_t lppLen;
        buildCayenneLPP(lppBuf, lppLen);
        if (lppLen != 32) {
          Serial0.printf("[LoRa] WARN: unexpected payload length %u, skipping TX\n", lppLen);
          nextTxAt = millis() + SEND_RETRY_MS;
          return;
        }
        char *hex = bytesToHex(lppBuf, lppLen);
        Serial0.printf("[LoRa] CayenneLPP (%d bytes): %s\n", lppLen, hex);
        // Drain any Class C downlinks that arrived during the multi-second
        // Modbus read - sendRawCommand() would otherwise flush them from the
        // UART RX buffer before the uplink goes out.
        checkLoRaAsync();
        RAKLoRa.rk_sendData(1, hex);
      }
      loraState = SENDING;
      sendStart = millis();
      break;

    case SENDING:
      if (millis() - sendStart > 18000) {
        // No TX_DONE within the window: the module may have accepted the
        // command but the radio never transmitted (wedged or duty-cycle
        // blocked). Treat it as a failure so we retry/reset instead of
        // pretending the uplink went out.
        Serial0.println("[LoRa] --- No TX_DONE from module ---");
        sendFail();
        break;
      }
      {
        String ret = RAKLoRa.rk_recvData();
        if (ret.length() == 0) break;
        if (ret.indexOf("TX_DONE") >= 0) {
          // +EVT:TX_DONE:1 = the actual air-time transmission completed.
          // "OK" alone only means the command was accepted, not sent.
          Serial0.println("[LoRa] +++ Message sent successfully (TX_DONE) +++");
          sendRetries = 0;
          loraState = LISTENING;
          sendStart = millis();
        } else if (ret.indexOf("TX_FAIL") >= 0 || ret.indexOf("ERROR") >= 0 ||
                   ret.indexOf("AT_BUSY") >= 0 || ret.indexOf("AT_PARAM") >= 0) {
          Serial0.println("[LoRa] --- Send failed: " + ret + " ---");
          sendFail();
        } else if (ret.indexOf("OK") >= 0) {
          // Command accepted - keep waiting for the TX_DONE event that
          // confirms the radio actually transmitted.
          Serial0.println("[LoRa] AT+SEND accepted, awaiting TX_DONE...");
        } else {
          handleDownlink(ret);
        }
      }
      break;

    case LISTENING:
      if (millis() - sendStart > 18000) {
        Serial0.println("[LoRa] Listen window closed");
        loraState = IDLE;
        break;
      }
      {
        String ret = RAKLoRa.rk_recvData();
        if (ret.length() == 0) break;
        handleDownlink(ret);
      }
      break;
  }
}
