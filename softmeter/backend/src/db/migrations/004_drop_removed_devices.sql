-- Auto-registration was removed: uplinks never create meters anymore,
-- so the removed-device tombstone table is no longer needed.
DROP TABLE IF EXISTS removed_devices;
