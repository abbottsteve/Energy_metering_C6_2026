import { Module } from '@nestjs/common';
import { AlertEvaluator } from './alert.evaluator';
import { AlertsService } from './alerts.service';
import { AlertsController } from './alerts.controller';

@Module({
  providers: [AlertEvaluator, AlertsService],
  exports: [AlertEvaluator],
  controllers: [AlertsController],
})
export class AlertsModule {}
