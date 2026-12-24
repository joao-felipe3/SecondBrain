import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { MemoryService, type MemoryStatus } from './memory.service';

export class TurnMemoryDto {
  @IsBoolean()
  enabled!: boolean;
}

@ApiTags('memory')
@Controller('memory')
export class MemoryController {
  constructor(private readonly memory: MemoryService) {}

  @Get()
  @ApiOperation({ summary: 'Se a memória está ligada, o que ela guarda e quanto custaria ligar' })
  status(@CurrentUser() userId: string): Promise<MemoryStatus> {
    return this.memory.status(userId);
  }

  @Put()
  @ApiOperation({ summary: 'Ligar ou desligar; desligar para de guardar e de procurar, sem apagar' })
  turn(@CurrentUser() userId: string, @Body() body: TurnMemoryDto): Promise<MemoryStatus> {
    return this.memory.turn(userId, body.enabled);
  }

  @Delete()
  @ApiOperation({ summary: 'Desligar e apagar tudo o que a memória guardou' })
  erase(@CurrentUser() userId: string): Promise<MemoryStatus> {
    return this.memory.erase(userId);
  }
}
