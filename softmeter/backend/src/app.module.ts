import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DbModule } from './db/db.module';
import { LiveModule } from './live/live.module';
import { TtnModule } from './ttn/ttn.module';
import { TelemetryModule } from './telemetry/telemetry.module';
import { AlertsModule } from './alerts/alerts.module';
import { MetersModule } from './meters/meters.module';
import { SitesModule } from './sites/sites.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    DbModule,
    LiveModule,
    TtnModule,
    TelemetryModule,
    AlertsModule,
    MetersModule,
    SitesModule,
    AuthModule,
  ],
})
export class AppModule {}
