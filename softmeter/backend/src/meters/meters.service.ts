import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { LiveService, LiveSnapshot } from '../live/live.service';

export interface MeterBody {
  external_id: string;
  dev_eui?: string;
  device_id?: string;
  site_id?: number | null;
  name?: string;
  type?: string;
  phase_count?: number;
  config?: Record<string, unknown>;
}

const GRANULARITY_SECONDS: Record<string, number> = {
  '1m': 60,
  '15m': 900,
  hourly: 3600,
  daily: 86400,
};

@Injectable()
export class MetersService {
  constructor(
    @Inject('PG_POOL') private readonly pool: Pool,
    private readonly live: LiveService,
  ) {}

  async list() {
    const res = await this.pool.query(
      `SELECT m.*, s.name AS site_name
       FROM meters m LEFT JOIN sites s ON s.id = m.site_id
       ORDER BY m.id`,
    );
    const meters = [];
    for (const row of res.rows) {
      const snapshot = await this.live.getLive(row.id);
      meters.push(snapshot ? { ...row, live: snapshot } : row);
    }
    return meters;
  }

  async get(id: number) {
    const res = await this.pool.query(
      `SELECT m.*, s.name AS site_name
       FROM meters m LEFT JOIN sites s ON s.id = m.site_id
       WHERE m.id = $1`,
      [id],
    );
    if (res.rowCount === 0) return null;
    const live = await this.live.getLive(id);
    return live ? { ...res.rows[0], live } : res.rows[0];
  }

  async create(body: MeterBody) {
    const res = await this.pool.query(
      `INSERT INTO meters (external_id, dev_eui, device_id, site_id, name, type, phase_count, config)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        body.external_id,
        body.dev_eui ?? null,
        body.device_id ?? null,
        body.site_id ?? null,
        body.name ?? body.external_id,
        body.type ?? 'smart-energy-meter',
        body.phase_count ?? 1,
        JSON.stringify(body.config ?? {}),
      ],
    );
    return res.rows[0];
  }

  async update(id: number, body: Partial<MeterBody>) {
    const current = await this.pool.query('SELECT * FROM meters WHERE id = $1', [id]);
    if (current.rowCount === 0) return null;
    const m = current.rows[0];
    const res = await this.pool.query(
      `UPDATE meters SET
         external_id = $2, dev_eui = $3, device_id = $4, site_id = $5, name = $6,
         type = $7, phase_count = $8, config = $9
       WHERE id = $1 RETURNING *`,
      [
        id,
        body.external_id ?? m.external_id,
        body.dev_eui ?? m.dev_eui,
        body.device_id === undefined ? m.device_id : body.device_id,
        body.site_id === undefined ? m.site_id : body.site_id,
        body.name ?? m.name,
        body.type ?? m.type,
        body.phase_count ?? m.phase_count,
        JSON.stringify(body.config ?? m.config),
      ],
    );
    return res.rows[0];
  }

  async remove(id: number) {
    await this.pool.query('DELETE FROM meters WHERE id = $1', [id]);
  }

  async history(id: number, from?: string, to?: string, granularity = 'raw') {
    const where: string[] = ['meter_id = $1'];
    const params: unknown[] = [id];
    let i = 2;
    if (from) {
      where.push(`time >= $${i++}`);
      params.push(from);
    }
    if (to) {
      where.push(`time <= $${i++}`);
      params.push(to);
    }
    const secs = GRANULARITY_SECONDS[granularity];
    if (secs) {
      const res = await this.pool.query(
        `SELECT to_timestamp(floor(extract(epoch FROM time) / $${i++}) * $${i++}) AS time,
                avg(voltage) AS voltage,
                avg(current) AS current,
                avg(power_active) AS power_active,
                avg(power_reactive) AS power_reactive,
                max(energy_import_kwh) AS energy_import_kwh,
                avg(frequency) AS frequency
         FROM telemetry
         WHERE ${where.join(' AND ')}
         GROUP BY 1
         ORDER BY 1`,
        [...params, secs, secs],
      );
      return res.rows;
    }
    const res = await this.pool.query(
      `SELECT time, voltage, current, power_active, power_reactive,
              energy_import_kwh, frequency
       FROM telemetry
       WHERE ${where.join(' AND ')}
       ORDER BY time ASC
       LIMIT 10000`,
      params,
    );
    return res.rows;
  }

  async sites() {
    const res = await this.pool.query(
      `SELECT s.*, count(m.id) AS meter_count
       FROM sites s LEFT JOIN meters m ON m.site_id = s.id
       GROUP BY s.id
       ORDER BY s.id`,
    );
    return res.rows;
  }
}
