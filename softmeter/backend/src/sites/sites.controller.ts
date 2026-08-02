import { Body, Controller, Delete, Get, Inject, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { Pool } from 'pg';
import { JwtAuthGuard, Public } from '../auth/jwt.guard';

@Controller('api/sites')
export class SitesController {
  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  @Get()
  @Public()
  list(@Query('withMeters') withMeters?: string) {
    if (withMeters === 'true') {
      return this.pool.query(
        `SELECT s.*,
                COALESCE(json_agg(
                  json_build_object('id', m.id, 'external_id', m.external_id,
                                    'name', m.name, 'status', m.status, 'last_seen', m.last_seen)
                  ORDER BY m.id
                ) FILTER (WHERE m.id IS NOT NULL), '[]') AS meters
         FROM sites s LEFT JOIN meters m ON m.site_id = s.id
         GROUP BY s.id ORDER BY s.id`,
      ).then((r) => r.rows);
    }
    return this.pool.query(
      `SELECT s.*, count(m.id)::int AS meter_count
       FROM sites s LEFT JOIN meters m ON m.site_id = s.id
       GROUP BY s.id ORDER BY s.id`,
    ).then((r) => r.rows);
  }

  @Get(':id/meters')
  @Public()
  meters(@Param('id', ParseIntPipe) id: number) {
    return this.pool.query(
      `SELECT * FROM meters WHERE site_id = $1 ORDER BY id`,
      [id],
    ).then((r) => r.rows);
  }

  @Post()
  @JwtAuthGuard()
  create(@Body() body: { name: string; timezone?: string }) {
    return this.pool.query(
      `INSERT INTO sites (name, timezone) VALUES ($1, $2) RETURNING *`,
      [body.name, body.timezone ?? 'UTC'],
    ).then((r) => r.rows[0]);
  }

  @Put(':id')
  @JwtAuthGuard()
  update(@Param('id', ParseIntPipe) id: number, @Body() body: { name?: string; timezone?: string }) {
    const sets: string[] = [];
    const params: unknown[] = [id];
    let i = 2;
    if (body.name) {
      sets.push(`name = $${i++}`);
      params.push(body.name);
    }
    if (body.timezone) {
      sets.push(`timezone = $${i++}`);
      params.push(body.timezone);
    }
    if (sets.length === 0) return null;
    return this.pool.query(`UPDATE sites SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, params).then((r) => r.rows[0]);
  }

  @Delete(':id')
  @JwtAuthGuard()
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.pool.query('DELETE FROM sites WHERE id = $1', [id]);
  }
}
