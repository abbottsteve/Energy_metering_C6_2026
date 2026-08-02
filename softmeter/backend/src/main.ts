import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { loadConfig } from './config/config';

async function bootstrap() {
  const cfg = loadConfig();
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'warn', 'error'],
  });

  app.enableCors({
    origin: cfg.nodeEnv === 'production' ? false : true,
  });

  await app.listen(cfg.port);
  Logger.log(`Soft Energy Meter API listening on :${cfg.port}`, 'Bootstrap');
}

bootstrap();
