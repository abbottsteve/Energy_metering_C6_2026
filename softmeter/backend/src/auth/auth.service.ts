import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import { createHash, randomInt } from 'crypto';
import jwt from 'jsonwebtoken';
import { loadConfig } from '../config/config';
import { AuthUser } from './jwt.guard';

const RESET_TTL_MINUTES = 15;
const MIN_PASSWORD_LENGTH = 8;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  async login(username: string, password: string) {
    const res = await this.pool.query(
      'SELECT id, username, password_hash, role FROM users WHERE username = $1',
      [username],
    );
    const user = res.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new UnauthorizedException('invalid credentials');
    }
    const authUser: AuthUser = { sub: user.id, username: user.username, role: user.role };
    const token = jwt.sign(authUser, loadConfig().jwtSecret, { expiresIn: '24h' });
    return { token, user: { id: user.id, username: user.username, role: user.role } };
  }

  async profile(user: AuthUser) {
    return user;
  }

  async register(username: string, password: string) {
    const uname = username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(uname)) {
      throw new BadRequestException('username must be 3-32 characters using letters, digits, . _ -');
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    const existing = await this.pool.query('SELECT 1 FROM users WHERE username = $1', [uname]);
    if (existing.rowCount) {
      throw new ConflictException('username is already taken');
    }
    const hash = await bcrypt.hash(password, 10);
    const res = await this.pool.query(
      `INSERT INTO users (username, password_hash, role)
       VALUES ($1, $2, 'operator')
       RETURNING id, username, role`,
      [uname, hash],
    );
    return res.rows[0];
  }

  async requestPasswordReset(username: string) {
    const res = await this.pool.query('SELECT id FROM users WHERE username = $1', [username.trim().toLowerCase()]);
    if (!res.rowCount) {
      throw new NotFoundException('no account found with that username');
    }
    const userId = res.rows[0].id;
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.pool.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + interval '${RESET_TTL_MINUTES} minutes')`,
      [userId, hashToken(code)],
    );
    return { code, expiresInMinutes: RESET_TTL_MINUTES };
  }

  async resetPassword(username: string, code: string, newPassword: string) {
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    const res = await this.pool.query(
      `SELECT r.user_id, u.username
       FROM password_reset_tokens r JOIN users u ON u.id = r.user_id
       WHERE r.token_hash = $1 AND r.expires_at > now()
       ORDER BY r.created_at DESC
       LIMIT 1`,
      [hashToken(code.trim())],
    );
    if (!res.rowCount || res.rows[0].username !== username.trim().toLowerCase()) {
      throw new BadRequestException('invalid or expired reset code');
    }
    const userId = res.rows[0].user_id;
    const hash = await bcrypt.hash(newPassword, 10);
    await this.pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, userId]);
    await this.pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
    return { ok: true };
  }
}
