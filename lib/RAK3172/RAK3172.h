#ifndef RAK3172_h
#define RAK3172_h
// RAK3172 RUI4: NWM=1=LoRaWAN, NWM=0=LoRaP2P
#define LoRaWAN 1
#define LoRaP2P 0
#define OTAA 1
#define ABP 0

#include "Arduino.h"

class RAK3172
{
  public:
    RAK3172(Stream& serial, Stream& serial1);
    bool rk_getVersion(void);
    String rk_getLoRaStatus(void);
    void rk_sleep(int mode);
    void rk_reset(void);
    bool rk_setSendinterval(int mode, int value);
    bool rk_setRate(int rate);
    bool rk_setClass(String classMode);
    bool rk_setRegion(int region);
    bool rk_setWorkingMode(int mode);
    bool rk_initOTAA(String devEUI, String appEUI, String appKEY);
    bool rk_initABP(String devADDR, String nwksKEY, String appsKEY);
    bool rk_setJoinMode(int mode);
    bool rk_joinLoRaNetwork(int timeout);
    String rk_getChannelList(void);
    bool rk_sendData(int port, const char* datahex);
    bool rk_isConfirm(int type);
    String rk_recvData(void);
    String rk_recvLine(unsigned long timeoutMs);
    bool rk_initP2P(String FREQ, int SF, int BW, int CR, int PRlen, int PWR);
    bool rk_sendP2PData(char* datahex);
    String rk_recvP2PData(void);
    String rk_checkDeviceStatus(void);
    bool rk_setUARTConfig(int UartPort, int Baud);
    bool sendRawCommand(String command);
    bool sendRawCommand(const char* command);
    void rk_resetEchoOff(void);

  private:
    Stream& _serial;
    Stream& _serial1;
    bool _echo_off;
    String _recvBuf;
    String _devADDR = "00112233";
    String _devEUI = "60C5A8FFFE000001";
    String _appEUI = "";
    String _nwksKEY = "";
    String _appKEY = "";
    String _appsKEY = "";
};

#endif
