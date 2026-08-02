#include "Arduino.h"
#include "RAK3172.h"

extern "C"
{
#include "string.h"
#include "stdlib.h"
}
String ret = "";
String command = "";

RAK3172::RAK3172(Stream &serial, Stream &serial1) : _serial(serial), _serial1(serial1), _echo_off(false)
{
  _serial.setTimeout(2000);
  _serial1.setTimeout(1000);
}

// RAK3172 RUI4: AT+VER=?
bool RAK3172::rk_getVersion()
{
  return sendRawCommand(F("AT+VER=?"));
}

// RAK3172 RUI4: AT+NJS=?
// Response: AT+NJS=1\r\nOK\r\n
String RAK3172::rk_getLoRaStatus()
{
  sendRawCommand(F("AT+NJS=?"));
  ret = rk_recvData();
  ret.trim();
  return ret;
}

// RAK3172 RUI4: AT+CHE?
String RAK3172::rk_getChannelList()
{
  sendRawCommand(F("AT+CHE?"));
  ret = rk_recvData();
  ret.trim();
  return ret;
}

// RAK3172 RUI4: AT+ADR=0/1
bool RAK3172::rk_setRate(int rate)
{
  sendRawCommand("AT+ADR=" + (String)rate);
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

// RAK3172 RUI4: AT+CLASS=A/B/C
bool RAK3172::rk_setClass(String classMode)
{
  command = "AT+CLASS=" + classMode;
  sendRawCommand(command);
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

// RAK3172 RUI4: AT+BAND=EU433/CN470/...
bool RAK3172::rk_setRegion(int region)
{
  if (region > 11) {
    _serial1.println(F("Parameter error"));
    return false;
  }
  String REGION;
  switch (region) {
    case 0: REGION = "EU433"; break;
    case 1: REGION = "CN470"; break;
    case 2: REGION = "RU864"; break;
    case 3: REGION = "IN865"; break;
    case 4: REGION = "EU868"; break;
    case 5: REGION = "US915"; break;
    case 6: REGION = "AU915"; break;
    case 7: REGION = "KR920"; break;
    case 8: REGION = "AS923-1"; break;
    case 9: REGION = "AS923-2"; break;
    case 10: REGION = "AS923-3"; break;
    case 11: REGION = "AS923-4"; break;
  }
  _serial1.println("Current work region: " + REGION);
  sendRawCommand("AT+BAND=" + REGION);
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

// RAK3172 RUI4: AT+LPM=1 (sleep), AT+LPM=0 (wake)
void RAK3172::rk_sleep(int mode)
{
  switch (mode) {
    case 1: sendRawCommand(F("AT+LPM=1")); break;
    case 0: sendRawCommand(F("AT+LPM=0")); break;
    default: _serial1.println(F("Parameter error")); break;
  }
}

// RAK811 command — may not work on RAK3172 RUI4, retained for compatibility
bool RAK3172::rk_setSendinterval(int mode, int value)
{
  if (mode > 2) {
    _serial1.println("The mode set Error,the mode is '0','1' or '2'.");
    return false;
  }
  sendRawCommand("at+set_config=lora:send_interval:" + (String)mode + ":" + (String)value);
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

// RAK3172 RUI4: ATZ
void RAK3172::rk_reset(void)
{
  sendRawCommand(F("ATZ"));
}

// RAK3172 RUI4: AT+NWM=1 (LoRaWAN), AT+NWM=0 (P2P)
bool RAK3172::rk_setWorkingMode(int mode)
{
  switch (mode) {
    case 1: sendRawCommand(F("AT+NWM=1")); break; // LoRaWAN
    case 0: sendRawCommand(F("AT+NWM=0")); break; // P2P
    default: return false;
  }
  for(int i=0; i<10; i++) {
    ret = rk_recvData();
    if ((ret.indexOf("Initialization OK") >= 0) || (ret.indexOf("No switch work_mode") >= 0)) {
      return true;
    }
  }
  return false;
}

// RAK3172 RUI4: AT+NJM=1 (OTAA), AT+NJM=0 (ABP)
bool RAK3172::rk_setJoinMode(int mode)
{
  switch (mode) {
    case 0: sendRawCommand(F("AT+NJM=0")); break; // ABP
    case 1: sendRawCommand(F("AT+NJM=1")); break; // OTAA
    default: return false;
  }
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

// RAK3172 RUI4: AT+JOIN
// Events: +EVT:JOINED, +EVT:JOIN_FAIL
bool RAK3172::rk_joinLoRaNetwork(int timeout)
{
  sendRawCommand("AT+JOIN");
  ret = rk_recvData();
  if (ret != NULL) {
    if (ret.indexOf("OK") >= 0) { /* OK = join started */ }
    else if(ret.indexOf("ERROR") >= 0) { return false; }
  }
  for (int i = 0; i <= timeout/2; i++) {
    ret = rk_recvData();
    if (ret != NULL) {
      _serial1.print("<- " + ret);
      if (ret.indexOf("JOINED") >= 0 || ret.indexOf("+EVT:JOINED") >= 0) {
        _serial1.println(" JOIN SUCCESS");
        return true;
      }
      if (ret.indexOf("+EVT:JOIN_FAIL") >= 0) {
        _serial1.println(" JOIN FAILED");
        return false;
      }
    }
  }
  return false;
}

// RAK3172 RUI4: AT+DEVEUI=, AT+APPEUI=, AT+APPKEY=
bool RAK3172::rk_initOTAA(String devEUI, String appEUI, String appKEY)
{
  if (devEUI.length() == 16) { _devEUI = devEUI; }
  else { _serial1.println("The parameter devEUI is set incorrectly!"); }
  if (appEUI.length() == 16) { _appEUI = appEUI; }
  else { _serial1.println("The parameter appEUI is set incorrectly!"); }
  if (appKEY.length() == 32) { _appKEY = appKEY; }
  else { _serial1.println("The parameter appKEY is set incorrectly!"); }

  command = "AT+DEVEUI=" + _devEUI;
  sendRawCommand(command);
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) {
    command = "AT+APPEUI=" + _appEUI;
    sendRawCommand(command);
    ret = rk_recvData();
    if (ret.indexOf("OK") >= 0) {
      command = "AT+APPKEY=" + _appKEY;
      sendRawCommand(command);
      ret = rk_recvData();
      if (ret.indexOf("OK") >= 0) { return true; }
    }
  }
  return false;
}

// RAK3172 RUI4: AT+DEVADDR=, AT+NWKSKEY=, AT+APPSKEY=
bool RAK3172::rk_initABP(String devADDR, String nwksKEY, String appsKEY)
{
  if (devADDR.length() == 8) { _devADDR = devADDR; }
  else { _serial1.println(F("The parameter devADDR is set incorrectly!")); }
  if (nwksKEY.length() == 32) { _nwksKEY = nwksKEY; }
  else { _serial1.println(F("The parameter nwksKEY is set incorrectly!")); }
  if (appsKEY.length() == 32) { _appsKEY = appsKEY; }
  else { _serial1.println(F("The parameter appsKEY is set incorrectly!")); }
  command = "AT+DEVADDR=" + _devADDR;
  sendRawCommand(command);
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) {
    command = "AT+NWKSKEY=" + _nwksKEY;
    sendRawCommand(command);
    ret = rk_recvData();
    if (ret.indexOf("OK") >= 0) {
      command = "AT+APPSKEY=" + _appsKEY;
      sendRawCommand(command);
      ret = rk_recvData();
      if (ret.indexOf("OK") >= 0) { return true; }
    }
  }
  return false;
}

// RAK3172 RUI4: AT+CFM=0 (unconfirmed) / AT+CFM=1 (confirmed)
bool RAK3172::rk_isConfirm(int type)
{
  switch (type) {
    case 0: sendRawCommand(F("AT+CFM=0")); break;
    case 1: sendRawCommand(F("AT+CFM=1")); break;
    default: return false;
  }
  ret = rk_recvData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

// RAK3172 RUI4: AT+SEND=<port>:<hex_data>
// Builds the command in a stack buffer - no heap allocation, cannot truncate.
bool RAK3172::rk_sendData(int port, const char* datahex)
{
  char buf[96];
  snprintf(buf, sizeof(buf), "AT+SEND=%d:%s", port, datahex);
  sendRawCommand(buf);
  return true;
}

// Read one line from module (non-blocking after timeout)
String RAK3172::rk_recvLine(unsigned long timeoutMs)
{
  unsigned long start = millis();
  while (millis() - start < timeoutMs) {
    if (_serial.available()) {
      char c = _serial.read();
      if (c == '\n') {
        String line = _recvBuf;
        _recvBuf = "";
        line.trim();
        return line;
      } else if (c != '\r') {
        _recvBuf += c;
      }
    }
  }
  return "";
}

// RAK3172 RUI4 response reader
// Filters echo lines (AT-prefixed), returns OK/ERROR/events
String RAK3172::rk_recvData(void)
{
  String result = "";
  unsigned long start = millis();
  while (millis() - start < 3000) {
    String line = rk_recvLine(200);
    line.trim();
    if (line.length() == 0) continue;
    if (line.startsWith("AT")) continue;
    if (result.length() > 0) result += "\n";
    result += line;
    if (result.indexOf("OK") >= 0 || result.indexOf("ERROR") >= 0 ||
        result.indexOf("JOINED") >= 0 || result.indexOf("+EVT") >= 0 ||
        result.indexOf("AT_BUSY") >= 0 || result.indexOf("AT_PARAM") >= 0 ||
        result.indexOf("Initialization OK") >= 0 ||
        result.indexOf("No switch work_mode") >= 0) {
      break;
    }
  }
  result.trim();
  return result;
}

// RAK3172 P2P mode — RUI4 uses AT+NWM=0 then AT+TSEND=<hex>
// These P2P commands are retained for backward compatibility but may not work on RUI4
bool RAK3172::rk_initP2P(String FREQ, int SF, int BW, int CR, int PRlen, int PWR)
{
  command = "at+set_config=lorap2p:" + FREQ + "," + SF + "," + BW + "," + CR + "," + PRlen + "," + PWR;
  sendRawCommand(command);
  ret = rk_recvP2PData();
  if (ret.indexOf("OK") >= 0) { return true; }
  else { return false; }
}

String RAK3172::rk_recvP2PData(void)
{
  ret = _serial.readStringUntil('\n');
  ret.trim();
  return ret;
}

bool RAK3172::rk_sendP2PData(char *datahex)
{
  String DATAHEX = datahex;
  String command = "at+send=lorap2p:" + DATAHEX;
  sendRawCommand(command);
  return true;
}

// RAK811 command — retained for compatibility, may not work on RAK3172 RUI4
String RAK3172::rk_checkDeviceStatus(void)
{
  sendRawCommand(F("at+get_config=device:status"));
  ret = rk_recvP2PData();
  return ret;
}

// RAK811 command — retained for compatibility
bool RAK3172::rk_setUARTConfig(int UartPort, int Baud)
{
  command = "at+set_config=device:uart:" + (String)UartPort + ":" + (String)Baud;
  sendRawCommand(command);
  return true;
}

void RAK3172::rk_resetEchoOff(void) {
  _echo_off = false;
}

// Send a raw command to the module, disabling echo on first use
bool RAK3172::sendRawCommand(String cmd)
{
  return sendRawCommand(cmd.c_str());
}

bool RAK3172::sendRawCommand(const char* cmd)
{
  _recvBuf = "";
  while (_serial.available()) { _serial.read(); }
  if (!_echo_off) {
    _echo_off = true;
    _serial.println("ATE0");
    delay(100);
    while (_serial.available()) { _serial.read(); }
    delay(100);
  }
  _serial.println(cmd);
  delay(200);
  return true;
}
