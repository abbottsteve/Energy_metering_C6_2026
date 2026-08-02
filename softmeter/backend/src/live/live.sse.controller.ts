import { Controller, Get, Param, ParseIntPipe, Res } from '@nestjs/common';
import { Response } from 'express';
import { LiveService } from './live.service';
import { Public } from '../auth/jwt.guard';

@Controller('api')
export class LiveSseController {
  constructor(private readonly live: LiveService) {}

  private static open(res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 3000\n\n');
  }

  private static send(res: Response, event: string, data: unknown) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  @Get('live-stream')
  @Public()
  async allStream(@Res() res: Response) {
    LiveSseController.open(res);
    const cleanup = this.live.onLive((snapshot) => {
      if (res.writableEnded) {
        cleanup();
        return;
      }
      LiveSseController.send(res, 'telemetry', snapshot);
    });
    const heartbeat = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(heartbeat);
        return;
      }
      res.write(': ping\n\n');
    }, 15_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      cleanup();
    });
  }

  @Get('meters/:id/live-stream')
  @Public()
  async meterStream(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    LiveSseController.open(res);
    const snapshot = await this.live.getLive(id);
    if (snapshot) LiveSseController.send(res, 'telemetry', snapshot);
    const cleanup = this.live.onLive((s) => {
      if (res.writableEnded) {
        cleanup();
        return;
      }
      if (s.meterId === id) LiveSseController.send(res, 'telemetry', s);
    });
    const heartbeat = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(heartbeat);
        return;
      }
      res.write(': ping\n\n');
    }, 15_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      cleanup();
    });
  }
}
