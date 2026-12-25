import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { DueDoneDto, DueItemDto } from './due-items.dto';
import { DueItemsService } from './due-items.service';

@ApiTags('due-items')
@Controller('due-items')
export class DueItemsController {
  constructor(private readonly items: DueItemsService) {}

  @Get()
  @ApiOperation({ summary: 'Os registros com vencimento, do mais próximo ao mais distante' })
  list(@CurrentUser() userId: string) {
    return this.items.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Criar um registro com vencimento' })
  add(@CurrentUser() userId: string, @Body() body: DueItemDto) {
    return this.items.add(userId, body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Editar um registro' })
  update(@CurrentUser() userId: string, @Param('id') id: string, @Body() body: DueItemDto) {
    return this.items.update(userId, id, body);
  }

  @Post(':id/done')
  @ApiOperation({ summary: 'Pago, renovado ou resolvido: vai para o próximo vencimento' })
  done(@CurrentUser() userId: string, @Param('id') id: string, @Body() { today }: DueDoneDto) {
    return this.items.done(userId, id, today);
  }

  @Post(':id/undo-done')
  @ApiOperation({ summary: 'Desfaz o último "resolvido"' })
  undoDone(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.items.undoDone(userId, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Apagar um registro' })
  remove(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.items.remove(userId, id);
  }
}
