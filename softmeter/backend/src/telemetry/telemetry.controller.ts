import { Controller, Get, Inject, Query } from '@nestjs/common';
import { Pool } from 'pg';
import { LiveService } from '../live/live.service';
import { Public } from '../auth/jwt.guard';

const GRANULARITY_SECONDS: Record<string, number> = {
  '1m': 60,
  '15m': 900,
  hourly: 3600,
  daily: 86400,
};

@Controller('api/telemetry')
export class TelemetryController {
  constructor(
    @Inject('PG_POOL') private readonly pool: Pool,
    private readonly live: LiveService,
  ) {}

  @Get('live')
  @Public()
  async allLive() {
    const meters = await this.pool.query('SELECT id, name, external_id FROM meters');
    const out = [];
    for (const m of meters.rows) {
      const snapshot = await this.live.getLive(m.id);
      if (snapshot) out.push(snapshot);
    }
    return out;
  }

  @Get('summary')
  @Public()
  async summary(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('granularity') granularity = 'hourly',
  ) {
    const where: string[] = [];
    const params: unknown[] = [];
    let i = 1;
    if (from) {
      where.push(`time >= $${i++}`);
      params.push(from);
    }
    if (to) {
      where.push(`time <= $${i++}`);
      params.push(to);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const secs = GRANULARITY_SECONDS[granularity];
    if (!secs) return [];
    const res = await this.pool.query(
      `SELECT to_timestamp(floor(extract(epoch FROM time) / $${i++}) * $${i++}) AS time,
              sum(power_active)      AS power_active,
              avg(voltage)           AS voltage,
              sum(current)           AS current,
              sum(power_reactive)    AS power_reactive,
              max(energy_import_kwh) AS energy_import_kwh,
              count(*)               AS samples
       FROM telemetry
       ${whereSql}
       GROUP BY 1
       ORDER BY 1`,
      [...params, secs, secs],
    );
    return res.rows;
  }
}
