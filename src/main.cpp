#include <Arduino.h>
#include <ModbusMaster.h>
#include <SoftwareSerial.h>
#include <RAK3172.h>

#define RELAY_PIN 22
#define TX_PIN 3
#define RX_PIN 2
#define LORA_RX 4
#define LORA_TX 5

SoftwareSerial modbus(RX_PIN, TX_PIN);
ModbusMaster smartmeter;
RAK3172 RAKLoRa(Serial1, Serial);

uint32_t regs[9];
uint16_t dev_registry[9][2] = {
  {0x130,1},{0x131,1},{0x139,2},{0x140,2},{0x148,2},{0x150,2},{0x158,1},{0xA000,2},{0xA01E,2}
};

bool relayState = false;
unsigned long lastTx = 0;
unsigned long lastJoinCheck = 0;
bool moduleJoined = false;
enum { IDLE, SENDING, LISTENING } loraState = IDLE;
unsigned long sendStart = 0;
int sendRetries = 0;
#define MAX_SEND_RETRIES 2
#define TX_INTERVAL_MS 120000

String bytesToHex(uint8_t *buf, uint16_t len) {
  String out = "";
  for (uint16_t i = 0; i < len; i++) {
    if (buf[i] < 0x10) out += "0";
    out += String(buf[i], HEX);
  }
  return out;
}

void buildCayenneLPP(uint8_t *buf, uint16_t &len) {
  len = 0;
  // Ch1: Voltage (0x02 analog, 0.01V)
  int16_t v = regs[1];
  buf[len++] = 1; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch2: Current (0x02 analog, 0.01A)
  v = regs[2] / 10;
  buf[len++] = 2; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch3: Active Power (0x02 analog, 0.01kW)
  v = regs[3] / 10;
  buf[len++] = 3; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch4: Frequency (0x02 analog, 0.01Hz)
  v = regs[0];
  buf[len++] = 4; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch5: Power Factor (0x02 analog, 0.01)
  v = regs[6] / 10;
  buf[len++] = 5; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch6: Total Energy (0x02 analog, 0.1kWh)
  v = regs[7] / 10;
  buf[len++] = 6; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
  // Ch7: Reactive Power (0x02 analog, 0.01kVAr)
  v = regs[4] / 10;
  buf[len++] = 7; buf[len++] = 0x02; buf[len++] = v >> 8; buf[len++] = v & 0xFF;
}

void handleDownlink(String data) {
  data.trim();
  if (data.length() == 0) return;
  if (data.startsWith("AT")) return;

  Serial.println("[LoRa] <- " + data);
  if (data.indexOf("RX_1") >= 0 || data.indexOf("RX_2") >= 0 || data.indexOf("RX_C") >= 0 || data.indexOf("RECV") >= 0) {
    Serial.println("[LoRa] *** Downlink received ***");
    int lastColon = data.lastIndexOf(':');
    if (lastColon >= 0 && lastColon < data.length() - 1) {
      String hexData = data.substring(lastColon + 1);
      long val = strtol(hexData.c_str(), NULL, 16);
      if (val == 1) {
        relayState = true; digitalWrite(RELAY_PIN, LOW); Serial.println("[Relay] +++ ON +++");
      } else if (val == 0) {
        relayState = false; digitalWrite(RELAY_PIN, HIGH); Serial.println("[Relay] --- OFF ---");
      }
    }
  }
}

void resetModule() {
  Serial.println("[LoRa] +++ Resetting module +++");
  RAKLoRa.sendRawCommand("ATZ");
  delay(3000);
  while (Serial1.available()) Serial1.read();
  moduleJoined = false;
  loraState = IDLE;
}

bool checkAndRejoin() {
  RAKLoRa.sendRawCommand("AT+NJS=?");
  String njs = RAKLoRa.rk_recvData();
  if (njs.indexOf("NJS=1") >= 0) {
    if (!moduleJoined) {
      moduleJoined = true;
      Serial.println("[LoRa] +++ Module is joined +++");
    }
    return true;
  }
  moduleJoined = false;
  Serial.println("[LoRa] --- Module not joined, attempting rejoin ---");
  for (int attempt = 0; attempt < 2; attempt++) {
    RAKLoRa.sendRawCommand("AT+JOIN");
    for (int i = 0; i < 15; i++) {
      String evt = RAKLoRa.rk_recvData();
      if (evt.length() == 0) continue;
      Serial.println("[LoRa]  <- " + evt);
      if (evt.indexOf("JOINED") >= 0) {
        moduleJoined = true;
        Serial.println("[LoRa] +++ Rejoin successful +++");
        return true;
      }
      if (evt.indexOf("JOIN_FAIL") >= 0 || evt.indexOf("ERROR") >= 0) break;
    }
    if (!moduleJoined) {
      Serial.println("[LoRa] Rejoin attempt failed, resetting module...");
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
      regs[m] = 0;
      Serial.printf("[MB] Reg 0x%03X fail: %02X\n", dev_registry[m][0], result);
      delay(1000);
    }
  }
  float f = regs[0]/100.0, v = regs[1]/100.0, a = regs[2]/1000.0;
  float pw = regs[3]/1000.0, pv = regs[4]/1000.0, pa = regs[5]/1000.0, pf = regs[6]/1000.0;
  float e = regs[7]/100.0;
  Serial.printf("[MB] %.2fHz  %.1fV  %.3fA\n", f, v, a);
  Serial.printf("[MB] P=%.3fkW  Q=%.3fkVAr  S=%.3fkVA  PF=%.3f\n", pw, pv, pa, pf);
  Serial.printf("[MB] Energy=%.2fkWh\n", e);
}

void setup() {
  Serial.begin(115200);
  delay(2000);
  Serial.println("[Sys] Energy Meter v1.0");
  Serial.println("[Sys] LoRaWAN Class: C, CFM: 0 (unconfirmed)");

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, HIGH);

  modbus.begin(9600, EspSoftwareSerial::SWSERIAL_8E1);
  smartmeter.begin(1, modbus);
  Serial.println("[MB] Init OK");

  Serial1.begin(115200, SERIAL_8N1, LORA_RX, LORA_TX);
  delay(500);
  while (Serial1.available()) Serial1.read();

  Serial.println("[LoRa] Sending AT+VER=? ...");
  RAKLoRa.rk_getVersion();
  String ver = RAKLoRa.rk_recvData();
  Serial.println("[LoRa] FW version: " + (ver.length() ? ver : "(no response)"));

  Serial.println("[LoRa] Checking join status (AT+NJS=?) ...");
  RAKLoRa.sendRawCommand("AT+NJS=?");
  String njs = RAKLoRa.rk_recvData();
  Serial.println("[LoRa] Join status: " + (njs.length() ? njs : "(no response)"));

  if (njs.indexOf("NJS=1") < 0) {
    Serial.println("[LoRa] Not joined, starting join procedure...");
    bool joined = false;
    for (int attempt = 0; attempt < 3 && !joined; attempt++) {
      Serial.printf("[LoRa] Join attempt %d/3 (AT+JOIN)\n", attempt + 1);
      RAKLoRa.sendRawCommand("AT+JOIN");
      for (int i = 0; i < 30; i++) {
        String evt = RAKLoRa.rk_recvData();
        if (evt.length()) Serial.println("[LoRa]  <- " + evt);
        if (evt.indexOf("JOINED") >= 0) { joined = true; break; }
        if (evt.indexOf("JOIN_FAIL") >= 0 || evt.indexOf("ERROR") >= 0) break;
      }
      if (!joined) {
        Serial.println("[LoRa] Join attempt failed, retrying in 5s...");
        delay(5000);
      }
    }
    Serial.println(joined ? "[LoRa] +++ Joined LoRaWAN network +++" : "[LoRa] --- Join failed ---");
  } else {
    Serial.println("[LoRa] +++ Already joined LoRaWAN network +++");
  }

  lastTx = millis() - 60000;
  delay(2000);
  Serial.println("[Sys] Ready - first reading in 1 minute");
}

void loop() {
  if (loraState == IDLE) {
    checkLoRaAsync();
  }

  // Check join status every 5 minutes
  if (!lastJoinCheck || millis() - lastJoinCheck > 300000) {
    lastJoinCheck = millis();
    if (!checkAndRejoin()) {
      Serial.println("[LoRa] --- Skipping send, module not joined ---");
      return;
    }
  }

  // State machine for send cycle
  switch (loraState) {
    case IDLE:
      if (lastTx && millis() - lastTx < TX_INTERVAL_MS) return;
      sendStart = millis();
      Serial.println("[Sys] Read meter");
      meter_reading();
      Serial.printf("[Sys] Meter read took %ums\n", millis() - sendStart);
      {
        uint8_t lppBuf[32]; uint16_t lppLen;
        buildCayenneLPP(lppBuf, lppLen);
        String hexPayload = bytesToHex(lppBuf, lppLen);
        Serial.printf("[LoRa] CayenneLPP (%d bytes): %s\n", lppLen, hexPayload.c_str());
        RAKLoRa.rk_sendData(1, hexPayload);
      }
      loraState = SENDING;
      sendStart = millis();
      sendRetries = 0;
      break;

    case SENDING:
      if (millis() - sendStart > 18000) {
        Serial.println("[LoRa] --- No response from module ---");
        sendRetries++;
        if (sendRetries >= MAX_SEND_RETRIES) {
          resetModule();
          checkAndRejoin();
        }
        lastTx = millis();
        loraState = IDLE;
        break;
      }
      {
        String ret = RAKLoRa.rk_recvData();
        if (ret.length() == 0) break;
        if (ret.indexOf("OK") >= 0) {
          Serial.println("[LoRa] +++ Message sent successfully +++");
          loraState = LISTENING;
          sendStart = millis();
        } else if (ret.indexOf("ERROR") >= 0) {
          Serial.println("[LoRa] --- Send failed ---");
          lastTx = millis();
          loraState = IDLE;
        } else {
          handleDownlink(ret);
        }
      }
      break;

    case LISTENING:
      if (millis() - sendStart > 18000) {
        Serial.println("[LoRa] Listen window closed");
        lastTx = millis();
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
