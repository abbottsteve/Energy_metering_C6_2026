import { Module } from '@nestjs/common';
import { TtnService } from './ttn.service';

@Module({
  providers: [TtnService],
  exports: [TtnService],
})
export class TtnModule {}
