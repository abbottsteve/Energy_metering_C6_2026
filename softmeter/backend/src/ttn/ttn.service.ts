import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as mqtt from 'mqtt';
import { loadConfig } from '../config/config';
import { decodeCayenneLpp } from './cayenne.decoder';

export interface TelemetryReading {
  meterExternalId: string;
  devEui: string;
  deviceId: string;
  ts: string;
  fCnt: number;
  fPort: number;
  voltage: number;
  current: number;
  powerActive: number;
  powerReactive: number;
  energyImportKwh: number;
  frequency: number;
  powerFactor: number;
  health: number;
  rssi: number;
  snr: number;
  rawPayloadHex: string;
}

interface TtnUplink {
  end_device_ids?: { device_id?: string; dev_eui?: string; application_ids?: { application_id?: string } };
  received_at?: string;
  uplink_message?: {
    f_port?: number;
    f_cnt?: number;
    frm_payload?: string;
    decoded_payload?: Record<string, number | string>;
    rx_metadata?: Array<{ rssi?: number; snr?: number }>;
    settings?: { data_rate?: { lora?: { bandwidth?: number; spreading_factor?: number } } };
  };
}

@Injectable()
export class TtnService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TtnService.name);
  private client?: mqtt.MqttClient;
  private reconnectTimer?: NodeJS.Timeout;

  constructor(private readonly emitter: EventEmitter2) {}

  onModuleInit() {
    const cfg = loadConfig().mqtt;
    this.logger.log(`Connecting MQTT ${cfg.host}:${cfg.port} as ${cfg.user} -> ${cfg.topicFilter}`);
    this.connect();
  }

  onModuleDestroy() {
    this.client?.end(true);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
  }

  private connect() {
    const cfg = loadConfig().mqtt;
    this.client = mqtt.connect({
      host: cfg.host,
      port: cfg.port,
      protocol: cfg.tls ? 'mqtts' : 'mqtt',
      username: cfg.user,
      password: cfg.password,
      clientId: `softmeter-${Math.random().toString(16).slice(2, 10)}`,
      keepalive: 60,
      reconnectPeriod: 5000,
      connectTimeout: 10000,
      clean: true,
    });

    this.client.on('connect', () => {
      this.logger.log('MQTT connected, subscribing...');
      this.client!.subscribe(cfg.topicFilter, { qos: 1 }, (err) => {
        if (err) this.logger.error(`subscribe failed: ${err.message}`);
        else this.logger.log(`subscribed to ${cfg.topicFilter}`);
      });
    });

    this.client.on('message', (topic, payload) => {
      try {
        this.handleMessage(topic, payload.toString());
      } catch (err) {
        this.logger.error(`message handling failed: ${(err as Error).message}`);
      }
    });

    this.client.on('error', (err) => {
      this.logger.error(`MQTT error: ${err.message}`);
    });

    this.client.on('close', () => {
      this.logger.warn('MQTT disconnected - reconnecting...');
    });
  }

  private handleMessage(topic: string, raw: string) {
    let msg: TtnUplink;
    try {
      msg = JSON.parse(raw);
    } catch {
      this.logger.warn(`non-JSON payload on ${topic}`);
      return;
    }

    const up = msg.uplink_message;
    if (!up) return;

    const devEui = msg.end_device_ids?.dev_eui || msg.end_device_ids?.device_id || 'unknown';
    const externalId = `MTR-${devEui.slice(-3)}`;

    let voltage = 0;
    let current = 0;
    let powerActive = 0;
    let powerReactive = 0;
    let energyImportKwh = 0;
    let frequency = 0;
    let powerFactor = 1;
    let health = 0;

    const dec = up.decoded_payload;
    const hex = Buffer.from(up.frm_payload || '', 'base64').toString('hex');
    const lpp = decodeCayenneLpp(hex);

    if (lpp) {
      // Decode the raw frm_payload - authoritative, and the only source of
      // the health channel (TTN's formatter output has no health key).
      voltage = lpp.voltage;
      current = lpp.current;
      powerActive = lpp.power_active;
      powerReactive = lpp.power_reactive;
      energyImportKwh = lpp.energy_import_kwh;
      frequency = lpp.frequency;
      powerFactor = lpp.power_factor;
      health = lpp.health;
    } else if (dec && Object.keys(dec).length > 0) {
      voltage = num(dec.voltage);
      current = num(dec.current);
      powerActive = num(dec.active_power_kw) * 1000;
      powerReactive = num(dec.reactive_power_kvar) * 1000;
      energyImportKwh = num(dec.energy_kwh);
      frequency = num(dec.frequency_hz);
      powerFactor = num(dec.power_factor);
    } else {
      this.logger.warn(`unable to decode payload for ${devEui}: ${hex}`);
    }

    const meta = up.rx_metadata?.[0] || {};

    const reading: TelemetryReading = {
      meterExternalId: externalId,
      devEui,
      deviceId: msg.end_device_ids?.device_id || '',
      ts: msg.received_at || new Date().toISOString(),
      fCnt: up.f_cnt ?? 0,
      fPort: up.f_port ?? 1,
      voltage,
      current,
      powerActive,
      powerReactive,
      energyImportKwh,
      frequency,
      powerFactor,
      health,
      rssi: meta.rssi ?? 0,
      snr: meta.snr ?? 0,
      rawPayloadHex: hex,
    };

    this.logger.log(
      `uplink ${devEui} fCnt=${reading.fCnt} ${voltage.toFixed(1)}V ${powerActive.toFixed(0)}W ${energyImportKwh.toFixed(2)}kWh`,
    );
    this.emitter.emit('telemetry.ingested', reading);
  }
}

function num(v: unknown): number {
  const n = typeof v === 'string' ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
}
