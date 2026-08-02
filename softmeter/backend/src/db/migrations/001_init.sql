CREATE EXTENSION IF NOT EXISTS timescaledb;

-- ==================== core tables ====================

CREATE TABLE IF NOT EXISTS sites (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  timezone    TEXT NOT NULL DEFAULT 'UTC',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS meters (
  id          SERIAL PRIMARY KEY,
  external_id TEXT NOT NULL UNIQUE,
  dev_eui     TEXT UNIQUE,
  site_id     INT REFERENCES sites(id) ON DELETE SET NULL,
  name        TEXT NOT NULL DEFAULT '',
  type        TEXT NOT NULL DEFAULT 'smart-energy-meter',
  phase_count INT NOT NULL DEFAULT 1,
  config      JSONB NOT NULL DEFAULT '{}',
  status      TEXT NOT NULL DEFAULT 'offline',
  last_seen   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_meters_site ON meters(site_id);
CREATE INDEX IF NOT EXISTS idx_meters_dev_eui ON meters(dev_eui);

CREATE TABLE IF NOT EXISTS telemetry (
  time               TIMESTAMPTZ NOT NULL,
  meter_id           INT NOT NULL REFERENCES meters(id) ON DELETE CASCADE,
  voltage            DOUBLE PRECISION,
  current            DOUBLE PRECISION,
  power_active       DOUBLE PRECISION,
  power_reactive     DOUBLE PRECISION,
  energy_import_kwh  DOUBLE PRECISION,
  frequency          DOUBLE PRECISION,
  raw_payload        JSONB
);

CREATE TABLE IF NOT EXISTS alert_rules (
  id               SERIAL PRIMARY KEY,
  meter_id         INT REFERENCES meters(id) ON DELETE CASCADE,
  type             TEXT NOT NULL,
  threshold        DOUBLE PRECISION NOT NULL,
  duration_seconds INT NOT NULL DEFAULT 0,
  enabled          BOOLEAN NOT NULL DEFAULT true,
  config           JSONB NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS alerts (
  id                SERIAL PRIMARY KEY,
  meter_id          INT NOT NULL REFERENCES meters(id) ON DELETE CASCADE,
  time              TIMESTAMPTZ NOT NULL DEFAULT now(),
  severity          TEXT NOT NULL,
  type              TEXT NOT NULL,
  message           TEXT NOT NULL,
  data              JSONB NOT NULL DEFAULT '{}',
  acknowledged      BOOLEAN NOT NULL DEFAULT false,
  acknowledged_by   TEXT,
  acknowledged_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_alerts_time ON alerts(time DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_meter ON alerts(meter_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_ack ON alerts(acknowledged, time DESC);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'operator',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==================== TimescaleDB (guarded) ====================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'timescaledb') THEN
    PERFORM create_hypertable('telemetry', 'time', chunk_time_interval => INTERVAL '1 day',
                              if_not_exists => TRUE);
    CREATE INDEX IF NOT EXISTS idx_telemetry_meter_time
      ON telemetry (meter_id, time DESC);

    -- continuous aggregates (hourly / daily summaries)
    -- note: utility statements must run via EXECUTE inside PL/pgSQL
    EXECUTE 'CREATE MATERIALIZED VIEW telemetry_hourly
      WITH (timescaledb.continuous) AS
        SELECT time_bucket(''1 hour'', time) AS bucket,
               meter_id,
               avg(power_active)   AS power_active_avg,
               max(power_active)   AS power_active_peak,
               avg(voltage)        AS voltage_avg,
               last(energy_import_kwh, time) AS energy_import_kwh
        FROM telemetry
        GROUP BY bucket, meter_id
      WITH NO DATA';

    EXECUTE 'CREATE MATERIALIZED VIEW telemetry_daily
      WITH (timescaledb.continuous) AS
        SELECT time_bucket(''1 day'', time) AS bucket,
               meter_id,
               avg(power_active)   AS power_active_avg,
               max(power_active)   AS power_active_peak,
               max(energy_import_kwh) - min(energy_import_kwh) AS energy_delta_kwh,
               avg(voltage)        AS voltage_avg
        FROM telemetry
        GROUP BY bucket, meter_id
      WITH NO DATA';
  END IF;
END
$$;
