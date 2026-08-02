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

export interface Meter {
  id: number;
  external_id: string;
  dev_eui: string | null;
  device_id: string | null;
  site_id: number | null;
  name: string;
  type: string;
  phase_count: number;
  config: Record<string, unknown>;
  status: string;
  last_seen: string | null;
  created_at: string;
  site_name?: string | null;
  live?: LiveSnapshot | null;
}

export interface Site {
  id: number;
  name: string;
  timezone: string;
  created_at: string;
  meter_count?: number;
  meters?: SiteMeter[];
}

export interface SiteMeter {
  id: number;
  external_id: string;
  name: string;
  status: string;
  last_seen: string | null;
}

export interface Alert {
  id: number;
  meter_id: number;
  time: string;
  severity: string;
  type: string;
  message: string;
  data: Record<string, unknown>;
  acknowledged: boolean;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  created_at: string;
  meter_name?: string;
  external_id?: string;
}

export interface AlertRule {
  id: number;
  meter_id: number | null;
  type: string;
  threshold: number;
  duration_seconds: number;
  enabled: boolean;
  config: Record<string, unknown>;
  created_at: string;
}

export interface HistoryPoint {
  time: string;
  voltage: number | null;
  current: number | null;
  power_active: number | null;
  power_reactive: number | null;
  energy_import_kwh: number | null;
  frequency: number | null;
}

export interface SummaryPoint {
  time: string;
  power_active: number | null;
  voltage: number | null;
  current: number | null;
  power_reactive: number | null;
  energy_import_kwh: number | null;
  samples: number;
}

export interface AuthUser {
  id: number;
  username: string;
  role: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}
