import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';
import { loadConfig } from '../config/config';

export interface Db {
  query: Pool['query'];
}

@Global()
@Module({
  providers: [
    {
      provide: 'PG_POOL',
      useFactory: () => {
        const cfg = loadConfig().db;
        return new Pool({
          host: cfg.host,
          port: cfg.port,
          user: cfg.user,
          password: cfg.password,
          database: cfg.name,
          max: 10,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 5_000,
        });
      },
    },
  ],
  exports: ['PG_POOL'],
})
export class DbModule {}
