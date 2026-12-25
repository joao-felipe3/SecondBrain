import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn } from 'class-validator';
import { CurrentUser } from '../user/current-user.decorator';
import { CreateDeviceDto } from './device-credentials.controller';
import { OUTSIDE_KEY_KINDS, type OutsideKeyKind } from './outside-key.schema';
import { OutsideKeysService, type OutsideKeyView } from './outside-keys.service';

export class CreateOutsideKeyDto extends CreateDeviceDto {
  @IsIn(OUTSIDE_KEY_KINDS)
  kind!: OutsideKeyKind;
}

export class UpdateOutsideKeyDto {
  @IsBoolean()
  readNotes!: boolean;
}

/** As chaves de fora. Só pelo app: uma chave não cria, não muda nem cancela outra. */
@ApiTags('auth')
@Controller('auth/keys')
export class OutsideKeysController {
  constructor(private readonly keys: OutsideKeysService) {}

  @Get()
  @ApiOperation({ summary: 'Chaves de acesso de fora' })
  list(@CurrentUser() userId: string): Promise<OutsideKeyView[]> {
    return this.keys.list(userId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Criar uma chave de fora. O segredo só aparece nesta resposta' })
  create(
    @CurrentUser() userId: string,
    @Body() { kind, name }: CreateOutsideKeyDto,
  ): Promise<OutsideKeyView & { token: string }> {
    return this.keys.create(userId, kind, name);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Deixar ou não a chave do Claude ler as notas' })
  update(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() { readNotes }: UpdateOutsideKeyDto,
  ): Promise<OutsideKeyView> {
    return this.keys.setReadNotes(userId, String(id), readNotes);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cancelar uma chave de fora' })
  revoke(@CurrentUser() userId: string, @Param('id', ParseObjectIdPipe) id: string): Promise<void> {
    return this.keys.revoke(userId, String(id));
  }
}
