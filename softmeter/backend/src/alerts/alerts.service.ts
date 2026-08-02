import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

export interface AlertQuery {
  meterId?: number;
  severity?: string;
  acknowledged?: boolean;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

@Injectable()
export class AlertsService {
  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  async list(q: AlertQuery) {
    const where: string[] = [];
    const params: unknown[] = [];
    let i = 1;
    if (q.meterId) {
      where.push(`meter_id = $${i++}`);
      params.push(q.meterId);
    }
    if (q.severity) {
      where.push(`severity = $${i++}`);
      params.push(q.severity);
    }
    if (q.acknowledged !== undefined) {
      where.push(`acknowledged = $${i++}`);
      params.push(q.acknowledged);
    }
    if (q.from) {
      where.push(`time >= $${i++}`);
      params.push(q.from);
    }
    if (q.to) {
      where.push(`time <= $${i++}`);
      params.push(q.to);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(q.limit ?? 100, 500);
    const offset = q.offset ?? 0;
    params.push(limit, offset);
    const res = await this.pool.query(
      `SELECT a.*, m.name AS meter_name, m.external_id
       FROM alerts a JOIN meters m ON m.id = a.meter_id
       ${whereSql}
       ORDER BY a.time DESC
       LIMIT $${i++} OFFSET $${i++}`,
      params,
    );
    const count = await this.pool.query(`SELECT count(*)::int AS n FROM alerts ${whereSql}`, params.slice(0, params.length - 2));
    return { alerts: res.rows, total: count.rows[0].n };
  }

  async get(id: number) {
    const res = await this.pool.query(
      `SELECT a.*, m.name AS meter_name, m.external_id
       FROM alerts a JOIN meters m ON m.id = a.meter_id
       WHERE a.id = $1`,
      [id],
    );
    return res.rows[0] ?? null;
  }

  async acknowledge(id: number, by: string) {
    const res = await this.pool.query(
      `UPDATE alerts SET acknowledged = true, acknowledged_by = $2, acknowledged_at = now()
       WHERE id = $1 RETURNING *`,
      [id, by],
    );
    return res.rows[0] ?? null;
  }

  async listRules() {
    const res = await this.pool.query('SELECT * FROM alert_rules ORDER BY id');
    return res.rows;
  }

  async createRule(body: {
    meter_id?: number | null;
    type: string;
    threshold: number;
    duration_seconds?: number;
    enabled?: boolean;
    config?: Record<string, unknown>;
  }) {
    const res = await this.pool.query(
      `INSERT INTO alert_rules (meter_id, type, threshold, duration_seconds, enabled, config)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        body.meter_id ?? null,
        body.type,
        body.threshold,
        body.duration_seconds ?? 0,
        body.enabled ?? true,
        JSON.stringify(body.config ?? {}),
      ],
    );
    return res.rows[0];
  }

  async updateRule(id: number, body: Partial<AlertRuleBody>) {
    const current = await this.pool.query('SELECT * FROM alert_rules WHERE id = $1', [id]);
    if (current.rowCount === 0) return null;
    const r = current.rows[0];
    const res = await this.pool.query(
      `UPDATE alert_rules SET
         meter_id = $2, type = $3, threshold = $4, duration_seconds = $5, enabled = $6, config = $7
       WHERE id = $1 RETURNING *`,
      [
        id,
        body.meter_id ?? r.meter_id,
        body.type ?? r.type,
        body.threshold ?? r.threshold,
        body.duration_seconds ?? r.duration_seconds,
        body.enabled ?? r.enabled,
        JSON.stringify(body.config ?? r.config),
      ],
    );
    return res.rows[0];
  }

  async deleteRule(id: number) {
    await this.pool.query('DELETE FROM alert_rules WHERE id = $1', [id]);
  }
}

type AlertRuleBody = {
  meter_id: number | null;
  type: string;
  threshold: number;
  duration_seconds: number;
  enabled: boolean;
  config: Record<string, unknown>;
};
