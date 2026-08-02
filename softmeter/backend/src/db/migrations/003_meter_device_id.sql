ALTER TABLE meters ADD COLUMN IF NOT EXISTS device_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_meters_device_id
  ON meters(device_id) WHERE device_id IS NOT NULL;

-- Devices the user explicitly removed; uplinks must not auto-register them again
CREATE TABLE IF NOT EXISTS removed_devices (
  dev_eui    TEXT PRIMARY KEY,
  removed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
