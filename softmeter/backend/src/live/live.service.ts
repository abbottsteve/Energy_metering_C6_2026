import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { createClient, RedisClientType } from 'redis';
import { loadConfig } from '../config/config';

export interface LiveSnapshot {
  meterId: number;
  externalId: string;
  devEui: string;
  name: string;
  siteId: number | null;
  status: string;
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
  ts: string;
}

const LIVE_TTL_SECONDS = 600;

@Injectable()
export class LiveService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LiveService.name);
  private redis?: RedisClientType;
  private redisOk = false;
  private memory = new Map<number, LiveSnapshot>();

  constructor(private readonly emitter: EventEmitter2) {}

  async onModuleInit() {
    const cfg = loadConfig().redis;
    try {
      this.redis = createClient({
        url: `redis://${cfg.password ? encodeURIComponent(cfg.password) + '@' : ''}${cfg.host}:${cfg.port}`,
        socket: { connectTimeout: 2000, reconnectStrategy: (retries) => Math.min(retries * 1000, 10000) },
      });
      this.redis.on('error', () => {
        if (this.redisOk) this.logger.warn('Redis connection lost - falling back to in-memory cache');
        this.redisOk = false;
      });
      this.redis.on('connect', () => {
        this.redisOk = true;
        this.logger.log('Redis connected');
      });
      await this.redis.connect();
      this.redisOk = true;
    } catch {
      this.redisOk = false;
      this.logger.warn('Redis unavailable - using in-memory live cache');
    }
  }

  async onModuleDestroy() {
    try {
      await this.redis?.quit();
    } catch {
      /* noop */
    }
  }

  async setLive(meterId: number, snapshot: LiveSnapshot) {
    this.memory.set(meterId, snapshot);
    const json = JSON.stringify(snapshot);
    if (this.redisOk && this.redis) {
      this.redis.set(`meter:${meterId}:live`, json, { EX: LIVE_TTL_SECONDS }).catch(() => {});
    }
    this.emitter.emit('telemetry.live', snapshot);
  }

  async getLive(meterId: number): Promise<LiveSnapshot | null> {
    if (this.redisOk && this.redis) {
      try {
        const raw = await this.redis.get(`meter:${meterId}:live`);
        if (raw) return JSON.parse(raw) as LiveSnapshot;
      } catch {
        /* fall through */
      }
    }
    return this.memory.get(meterId) ?? null;
  }

  onLive(callback: (snapshot: LiveSnapshot) => void): () => void {
    const listener = (snapshot: LiveSnapshot) => callback(snapshot);
    this.emitter.on('telemetry.live', listener);
    return () => this.emitter.off('telemetry.live', listener);
  }
}
