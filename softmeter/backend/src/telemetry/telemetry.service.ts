import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Pool } from 'pg';
import { TelemetryReading } from '../ttn/ttn.service';
import { LiveService, LiveSnapshot } from '../live/live.service';
import { AlertEvaluator } from '../alerts/alert.evaluator';

const OFFLINE_AFTER_SECONDS = 180;

@Injectable()
export class TelemetryService implements OnModuleInit {
  private readonly logger = new Logger(TelemetryService.name);

  constructor(
    @Inject('PG_POOL') private readonly pool: Pool,
    private readonly live: LiveService,
    private readonly evaluator: AlertEvaluator,
    private readonly emitter: EventEmitter2,
  ) {}

  onModuleInit() {
    this.emitter.on('telemetry.ingested', (r: TelemetryReading) => {
      this.ingest(r).catch((err) => this.logger.error(`ingest failed: ${err.message}`));
    });
    setInterval(() => this.flipOfflineMeters(), 30_000);
  }

  async ingest(reading: TelemetryReading) {
    const meterId = await this.ensureMeter(reading);
    if (!meterId) return;

    await this.pool.query(
      `INSERT INTO telemetry
         (time, meter_id, voltage, current, power_active, power_reactive,
          energy_import_kwh, frequency, raw_payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        reading.ts,
        meterId,
        reading.voltage,
        reading.current,
        reading.powerActive,
        reading.powerReactive,
        reading.energyImportKwh,
        reading.frequency,
        JSON.stringify(reading),
      ],
    );

    const meter = await this.pool.query(
      `UPDATE meters SET status = 'online', last_seen = now()
       WHERE id = $1
       RETURNING name, site_id`,
      [meterId],
    );

    const snapshot: LiveSnapshot = {
      meterId,
      externalId: reading.meterExternalId,
      devEui: reading.devEui,
      name: meter.rows[0]?.name || reading.meterExternalId,
      siteId: meter.rows[0]?.site_id ?? null,
      status: 'online',
      voltage: reading.voltage,
      current: reading.current,
      powerActive: reading.powerActive,
      powerReactive: reading.powerReactive,
      energyImportKwh: reading.energyImportKwh,
      frequency: reading.frequency,
      powerFactor: reading.powerFactor,
      health: reading.health,
      rssi: reading.rssi,
      snr: reading.snr,
      ts: reading.ts,
    };

    await this.live.setLive(meterId, snapshot);
    await this.evaluator.evaluate(meterId, snapshot);
  }

  private async ensureMeter(reading: TelemetryReading): Promise<number | null> {
    const { devEui, meterExternalId, deviceId } = reading;
    const existing = await this.pool.query(
      `UPDATE meters SET external_id = $2, device_id = COALESCE($3, device_id)
       WHERE dev_eui = $1
       RETURNING id`,
      [devEui, meterExternalId, deviceId || null],
    );
    if (!existing.rowCount) {
      this.logger.warn(
        `uplink from unregistered device ${devEui} dropped - register the device first`,
      );
      return null;
    }
    return existing.rows[0].id;
  }

  private async flipOfflineMeters() {
    try {
      const res = await this.pool.query(
        `UPDATE meters SET status = 'offline'
         WHERE status = 'online' AND last_seen < now() - interval '${OFFLINE_AFTER_SECONDS} seconds'
         RETURNING id`,
      );
      for (const row of res.rows) {
        this.logger.log(`meter ${row.id} marked offline`);
        const live = await this.live.getLive(row.id);
        if (live) {
          live.status = 'offline';
          await this.live.setLive(row.id, live);
        }
      }
    } catch (err) {
      this.logger.error(`offline flip failed: ${(err as Error).message}`);
    }
  }
}
