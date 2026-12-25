import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { SomedayService } from './services/someday.service';

@ApiTags('someday')
@Controller('someday')
export class SomedayController {
  constructor(private readonly someday: SomedayService) {}

  @Get()
  @ApiOperation({ summary: '"Um dia": pensamentos e tarefas guardados para depois, numa lista só' })
  list(@CurrentUser() userId: string) {
    return this.someday.list(userId);
  }

  @Post('thoughts/:id/return')
  @HttpCode(200)
  @ApiOperation({ summary: 'Devolver um pensamento guardado à Entrada da Descarga' })
  returnThought(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.someday.returnThought(userId, id);
  }
}
