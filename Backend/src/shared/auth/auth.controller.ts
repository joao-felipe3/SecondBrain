import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { authRequired } from './auth-required';
import { AuthService } from './auth.service';
import { LoginThrottle } from './login-throttle';
import { PASSWORD_MAX_LENGTH } from './password-hash';
import { Public } from './public.decorator';
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, SESSION_MS } from './session-cookie';

/** A mesma resposta para senha errada, senha ainda não criada e tentativas demais. */
export const LOGIN_REFUSED =
  'Não foi possível entrar. Confira a senha; depois de vários erros é preciso esperar alguns minutos.';

export class LoginDto {
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly throttle: LoginThrottle,
  ) {}

  @Post('login')
  @HttpCode(204)
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const address = request.ip ?? 'desconhecido';
    const token = this.throttle.take(address) ? await this.auth.login(body.password) : null;
    if (!token) throw new UnauthorizedException(LOGIN_REFUSED);
    this.throttle.clear(address);
    response.cookie(SESSION_COOKIE, token, { ...SESSION_COOKIE_OPTIONS, maxAge: SESSION_MS });
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    await this.auth.logout(request);
    response.clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS);
  }

  /** Responde sempre, com ou sem sessão: é como a tela descobre se precisa pedir a senha. */
  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(@Req() request: Request): Promise<{ required: boolean; authenticated: boolean }> {
    if (!authRequired()) return { required: false, authenticated: false };
    return { required: true, authenticated: (await this.auth.resolve(request)) !== null };
  }
}
