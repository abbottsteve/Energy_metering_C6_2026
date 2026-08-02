import 'dotenv/config';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  mqtt: {
    host: string;
    port: number;
    tls: boolean;
    user: string;
    password: string;
    topicFilter: string;
  };
  db: {
    host: string;
    port: number;
    user: string;
    password: string;
    name: string;
  };
  redis: {
    host: string;
    port: number;
    password: string;
  };
  jwtSecret: string;
  admin: { username: string; password: string };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: parseInt(env.PORT || '4000', 10),
    nodeEnv: env.NODE_ENV || 'development',
    mqtt: {
      host: env.MQTT_HOST || 'eu1.cloud.thethings.network',
      port: parseInt(env.MQTT_PORT || '1883', 10),
      tls: (env.MQTT_TLS || 'false').toLowerCase() === 'true',
      user: env.MQTT_USER || '',
      password: env.MQTT_PASSWORD || '',
      topicFilter: env.MQTT_TOPIC_FILTER || 'v3/+/devices/+/up',
    },
    db: {
      host: env.DB_HOST || '127.0.0.1',
      port: parseInt(env.DB_PORT || '5432', 10),
      user: env.DB_USER || 'postgres',
      password: env.DB_PASSWORD || '',
      name: env.DB_NAME || 'softmeter',
    },
    redis: {
      host: env.REDIS_HOST || '127.0.0.1',
      port: parseInt(env.REDIS_PORT || '6379', 10),
      password: env.REDIS_PASSWORD || '',
    },
    jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
    admin: {
      username: env.ADMIN_USERNAME || 'admin',
      password: env.ADMIN_PASSWORD || 'admin123',
    },
  };
}
