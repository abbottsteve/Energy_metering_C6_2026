import { readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { loadConfig } from '../config/config';

async function main() {
  const cfg = loadConfig();
  const client = new Client({
    host: cfg.db.host,
    port: cfg.db.port,
    user: cfg.db.user,
    password: cfg.db.password,
    database: cfg.db.name,
  });
  await client.connect();

  const hash = await bcrypt.hash(cfg.admin.password, 10);
  await client.query(
    `INSERT INTO users (username, password_hash, role)
     VALUES ($1, $2, 'admin')
     ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [cfg.admin.username, hash],
  );
  console.log(`upserted admin user '${cfg.admin.username}'`);

  const rules = [
    { type: 'over_voltage', threshold: 253, duration_seconds: 10, severity: 'critical', config: { field: 'voltage' } },
    { type: 'under_voltage', threshold: 190, duration_seconds: 10, severity: 'warning', config: { field: 'voltage', operator: 'lt' } },
    { type: 'over_current', threshold: 80, duration_seconds: 10, severity: 'critical', config: { field: 'current' } },
    { type: 'low_power_factor', threshold: 0.5, duration_seconds: 30, severity: 'warning', config: { field: 'power_factor', operator: 'lt' } },
    { type: 'outage', threshold: 0.5, duration_seconds: 30, severity: 'critical', config: { field: 'voltage', operator: 'lt' } },
  ];
  const count = await client.query('SELECT count(*)::int AS n FROM alert_rules');
  if (count.rows[0].n === 0) {
    for (const r of rules) {
      await client.query(
        `INSERT INTO alert_rules (meter_id, type, threshold, duration_seconds, config)
         VALUES (NULL, $1, $2, $3, $4)`,
        [r.type, r.threshold, r.duration_seconds, JSON.stringify({ ...r.config, severity: r.severity })],
      );
    }
    console.log(`seeded ${rules.length} global alert rules`);
  }

  const site = await client.query(`SELECT id FROM sites WHERE name = 'Main Site'`);
  if (site.rowCount === 0) {
    await client.query(`INSERT INTO sites (name, timezone) VALUES ('Main Site', 'UTC')`);
    console.log('seeded site "Main Site"');
  }

  await client.end();
  console.log('seed done');
}

main();
