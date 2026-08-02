import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { AlertsService, AlertQuery } from './alerts.service';
import { JwtAuthGuard, Public } from '../auth/jwt.guard';

@Controller('api/alerts')
export class AlertsController {
  constructor(private readonly service: AlertsService) {}

  @Get()
  @Public()
  list(@Query() q: AlertQuery) {
    return this.service.list(q);
  }

  @Get('rules')
  @Public()
  listRules() {
    return this.service.listRules();
  }

  @Get(':id')
  @Public()
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Patch(':id/acknowledge')
  @JwtAuthGuard()
  acknowledge(@Param('id', ParseIntPipe) id: number, @Req() req: { user?: { username?: string } }) {
    return this.service.acknowledge(id, req.user?.username || 'unknown');
  }

  @Post('rules')
  @JwtAuthGuard()
  createRule(@Body() body: Parameters<AlertsService['createRule']>[0]) {
    return this.service.createRule(body);
  }

  @Put('rules/:id')
  @JwtAuthGuard()
  updateRule(@Param('id', ParseIntPipe) id: number, @Body() body: Partial<Parameters<AlertsService['createRule']>[0]>) {
    return this.service.updateRule(id, body);
  }

  @Delete('rules/:id')
  @JwtAuthGuard()
  deleteRule(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteRule(id);
  }
}
