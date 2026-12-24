import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../user/current-user.decorator';
import { AppChangesService, type AppChangeView } from './app-changes.service';

@ApiTags('app-changes')
@Controller('app-changes')
export class AppChangesController {
  constructor(private readonly changes: AppChangesService) {}

  @Get()
  @ApiOperation({ summary: 'O que o app mudou, do mais novo para o mais antigo' })
  list(@CurrentUser() userId: string): Promise<AppChangeView[]> {
    return this.changes.list(userId);
  }

  @Post(':id/undo')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desfaz uma mudança e devolve a lista' })
  async undo(
    @CurrentUser() userId: string,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<AppChangeView[]> {
    await this.changes.undo(userId, id);
    return this.changes.list(userId);
  }
}
