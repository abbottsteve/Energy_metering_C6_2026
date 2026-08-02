import { Global, Module } from '@nestjs/common';
import { LiveService } from './live.service';
import { LiveSseController } from './live.sse.controller';
import { LiveGateway } from './live.gateway';

@Global()
@Module({
  providers: [LiveService, LiveGateway],
  exports: [LiveService],
  controllers: [LiveSseController],
})
export class LiveModule {}
