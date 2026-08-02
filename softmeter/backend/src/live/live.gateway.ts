import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { LiveService } from './live.service';

@WebSocketGateway({ path: '/ws', cors: { origin: '*' } })
@Injectable()
export class LiveGateway implements OnModuleInit {
  private readonly logger = new Logger(LiveGateway.name);

  @WebSocketServer()
  private server!: Server;

  constructor(private readonly live: LiveService) {}

  onModuleInit() {
    this.live.onLive((snapshot) => {
      if (!this.server) return;
      this.server.emit('telemetry.live', snapshot);
    });
    this.logger.log('WebSocket gateway ready at /ws');
  }
}
