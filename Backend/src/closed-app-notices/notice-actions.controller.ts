import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../shared/auth/public.decorator';
import { NoticeActionDto } from './notice-actions.dto';
import { NoticeActionsService } from './notice-actions.service';

@ApiTags('notice-actions')
@Controller('notice-actions')
export class NoticeActionsController {
  constructor(private readonly actions: NoticeActionsService) {}

  @Post()
  @Public() // a chave de uso único do aviso vale no lugar da sessão
  @HttpCode(204)
  @ApiOperation({ summary: '"Concluí" ou "Mais 10 min" tocado no próprio aviso' })
  act(@Body() { key, action }: NoticeActionDto): Promise<void> {
    return this.actions.act(key, action);
  }
}
