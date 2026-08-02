import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { Pool } from 'pg';
import { LiveSnapshot } from '../live/live.service';

export interface AlertRuleRow {
  id: number;
  meter_id: number | null;
  type: string;
  threshold: number;
  duration_seconds: number;
  enabled: boolean;
  config: Record<string, unknown>;
}

interface RuleState {
  since: number;
  active: boolean;
}

const FIELD_MAP: Record<string, string> = {
  over_voltage: 'voltage',
  under_voltage: 'voltage',
  over_current: 'current',
  low_power_factor: 'power_factor',
  outage: 'voltage',
  over_power: 'powerActive',
};

const DEFAULT_SEVERITY: Record<string, string> = {
  over_voltage: 'critical',
  over_current: 'critical',
  outage: 'critical',
  under_voltage: 'warning',
  low_power_factor: 'warning',
  over_power: 'warning',
};

@Injectable()
export class AlertEvaluator implements OnModuleInit {
  private readonly logger = new Logger(AlertEvaluator.name);
  private rules: AlertRuleRow[] = [];
  private state = new Map<string, RuleState>();

  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  async onModuleInit() {
    await this.refreshRules();
    setInterval(() => this.refreshRules(), 30_000);
  }

  async refreshRules() {
    try {
      const res = await this.pool.query<AlertRuleRow>('SELECT * FROM alert_rules WHERE enabled = true');
      this.rules = res.rows;
    } catch (err) {
      this.logger.error(`rule refresh failed: ${(err as Error).message}`);
    }
  }

  async evaluate(meterId: number, snapshot: LiveSnapshot) {
    for (const rule of this.rules) {
      if (rule.meter_id !== null && rule.meter_id !== meterId) continue;
      const field = FIELD_MAP[rule.type];
      if (!field) continue;
      const value = Number((snapshot as unknown as Record<string, unknown>)[field]);
      if (!Number.isFinite(value)) continue;

      const operator = (rule.config?.['operator'] as string) || 'gt';
      const lt = operator === 'lt';
      const fired = lt ? value < rule.threshold : value > rule.threshold;

      const key = `${rule.id}:${meterId}`;
      const st = this.state.get(key) ?? { since: Date.now(), active: false };

      if (fired) {
        if (!st.active) {
          const durationMs = (rule.duration_seconds || 0) * 1000;
          if (Date.now() - st.since >= durationMs) {
            st.active = true;
            await this.raiseAlert(meterId, rule, value, snapshot);
          }
        }
      } else {
        if (st.active || st.since) {
          st.active = false;
          st.since = Date.now();
        }
      }
      this.state.set(key, st);
    }
  }

  private async raiseAlert(meterId: number, rule: AlertRuleRow, value: number, snapshot: LiveSnapshot) {
    const severity = (rule.config?.['severity'] as string) || DEFAULT_SEVERITY[rule.type] || 'warning';
    const message = `${snapshot.name} (${snapshot.externalId}): ${rule.type.replace(/_/g, ' ')} - ${value.toFixed(2)} exceeds threshold ${rule.threshold}`;
    try {
      await this.pool.query(
        `INSERT INTO alerts (meter_id, severity, type, message, data)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          meterId,
          severity,
          rule.type,
          message,
          JSON.stringify({ rule_id: rule.id, threshold: rule.threshold, value, config: rule.config }),
        ],
      );
      this.logger.warn(`ALERT [${severity}] ${message}`);
    } catch (err) {
      this.logger.error(`alert insert failed: ${(err as Error).message}`);
    }
  }
}
