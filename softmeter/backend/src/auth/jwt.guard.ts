import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { HttpArgumentsHost } from '@nestjs/common/interfaces';
import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { loadConfig } from '../config/config';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface AuthUser {
  sub: number;
  username: string;
  role: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export class JwtAuthGuardImpl implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (Reflect.getMetadata(IS_PUBLIC_KEY, context.getHandler())) return true;
    if (Reflect.getMetadata(IS_PUBLIC_KEY, context.getClass())) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers['authorization'];
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('missing bearer token');
    }
    try {
      req.user = jwt.verify(header.slice(7), loadConfig().jwtSecret) as unknown as AuthUser;
      return true;
    } catch {
      throw new UnauthorizedException('invalid or expired token');
    }
  }
}

export const JwtAuthGuard = () => UseGuards(JwtAuthGuardImpl);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
);
