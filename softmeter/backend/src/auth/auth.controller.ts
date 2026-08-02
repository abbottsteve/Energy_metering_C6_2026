import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CurrentUser, JwtAuthGuard, Public } from './jwt.guard';
import { AuthUser } from './jwt.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('login')
  @Public()
  login(@Body() body: { username: string; password: string }) {
    return this.service.login(body.username, body.password);
  }

  @Post('register')
  @Public()
  register(@Body() body: { username: string; password: string }) {
    return this.service.register(body.username, body.password);
  }

  @Post('request-password-reset')
  @Public()
  requestPasswordReset(@Body() body: { username: string }) {
    return this.service.requestPasswordReset(body.username);
  }

  @Post('reset-password')
  @Public()
  resetPassword(@Body() body: { username: string; code: string; newPassword: string }) {
    return this.service.resetPassword(body.username, body.code, body.newPassword);
  }

  @Get('profile')
  @JwtAuthGuard()
  profile(@CurrentUser() user?: AuthUser) {
    return this.service.profile(user as AuthUser);
  }
}
