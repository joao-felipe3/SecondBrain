import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CyclesService } from '../services/cycles.service';
import { LootService } from '../services/loot.service';
import { CloseCycleDto, CreateLootDto, LootQueryDto } from '../dto/cycle-loot.dto';

@ApiTags('cycles')
@Controller('cycles')
export class CyclesController {
  constructor(private readonly cycles: CyclesService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Ciclos encerrados do usuário (com o relatório de legado)' })
  list(@Param('userId') userId: string, @Query('projectId') projectId?: string) {
    return this.cycles.list(userId, projectId);
  }

  @Post(':userId/projects/:projectId/close')
  @ApiOperation({
    summary: 'Encerrar o ciclo de um projeto, com relatório de legado (o projeto não muda)',
  })
  close(
    @Param('userId') userId: string,
    @Param('projectId') projectId: string,
    @Body() dto: CloseCycleDto,
  ) {
    return this.cycles.close(userId, projectId, dto);
  }

  @Post(':userId/:cycleId/reopen')
  @ApiOperation({ summary: 'Reabrir um ciclo encerrado (devolve o XP, se tinha saído)' })
  reopen(@Param('userId') userId: string, @Param('cycleId') cycleId: string) {
    return this.cycles.reopen(userId, cycleId);
  }
}

@ApiTags('loot')
@Controller('loot')
export class LootController {
  constructor(private readonly loot: LootService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Biblioteca de loot, com busca e etiqueta' })
  list(@Param('userId') userId: string, @Query() query: LootQueryDto) {
    return this.loot.list(userId, query);
  }

  @Get(':userId/tags')
  @ApiOperation({ summary: 'Etiquetas do loot, com a contagem' })
  tags(@Param('userId') userId: string) {
    return this.loot.tags(userId);
  }

  @Post(':userId')
  @ApiOperation({ summary: 'Guardar um loot (nota + passos + etiquetas); também vira modelo de tarefa' })
  create(@Param('userId') userId: string, @Body() dto: CreateLootDto) {
    return this.loot.create(userId, dto);
  }

  @Delete(':userId/:id')
  @ApiOperation({ summary: 'Apagar um loot (o modelo criado junto continua nos modelos)' })
  remove(@Param('userId') userId: string, @Param('id') id: string) {
    return this.loot.remove(userId, id);
  }
}
