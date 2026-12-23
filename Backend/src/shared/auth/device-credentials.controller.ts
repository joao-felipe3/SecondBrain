import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { CurrentUser } from '../user/current-user.decorator';
import { authRequired } from './auth-required';
import { AuthService, type DeviceView } from './auth.service';

export class CreateDeviceDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

/** As credenciais do Guardião. Só com a sessão do navegador: um aparelho não cria nem cancela outro. */
@ApiTags('auth')
@Controller('auth/devices')
export class DeviceCredentialsController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  @ApiOperation({ summary: 'Computadores com acesso' })
  list(@CurrentUser() userId: string): Promise<DeviceView[]> {
    return this.auth.listDevices(userId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Criar a credencial de um computador. O segredo só aparece nesta resposta' })
  create(
    @CurrentUser() userId: string,
    @Body() body: CreateDeviceDto,
  ): Promise<DeviceView & { token: string }> {
    // com o app aberto, qualquer um na rede criaria uma credencial que continuaria valendo depois
    if (!authRequired()) throw new ConflictException('O servidor não está pedindo sessão.');
    return this.auth.createDevice(userId, body.name);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cancelar o acesso de um computador' })
  async revoke(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    await this.auth.revokeDevice(userId, String(id));
  }
}
