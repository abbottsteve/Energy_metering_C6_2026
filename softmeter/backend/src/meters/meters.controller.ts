import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { JwtAuthGuard, Public } from '../auth/jwt.guard';
import { MeterBody, MetersService } from './meters.service';

@Controller('api/meters')
export class MetersController {
  constructor(private readonly service: MetersService) {}

  @Get()
  @Public()
  list() {
    return this.service.list();
  }

  @Get(':id')
  @Public()
  get(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Get(':id/live')
  @Public()
  live(@Param('id', ParseIntPipe) id: number) {
    return this.service.get(id);
  }

  @Get(':id/history')
  @Public()
  history(
    @Param('id', ParseIntPipe) id: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('granularity') granularity = 'raw',
  ) {
    return this.service.history(id, from, to, granularity);
  }

  @Post()
  @JwtAuthGuard()
  create(@Body() body: MeterBody) {
    return this.service.create(body);
  }

  @Put(':id')
  @JwtAuthGuard()
  update(@Param('id', ParseIntPipe) id: number, @Body() body: Partial<MeterBody>) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  @JwtAuthGuard()
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id);
  }
}
