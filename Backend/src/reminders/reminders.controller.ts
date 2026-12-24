import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../shared/auth/public.decorator';
import { ReminderActionDto } from './reminders.dto';
import { RemindersService } from './reminders.service';

/** Marcar e tirar o lembrete é parte da ficha da tarefa (`remindAt`); aqui ficam os botões dele. */
@ApiTags('reminders')
@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Post('actions')
  @Public() // a chave de uso único do aviso vale no lugar da sessão
  @HttpCode(204)
  @ApiOperation({ summary: '"Concluir" ou "Adiar" tocado no próprio aviso' })
  act(@Body() { key, action }: ReminderActionDto): Promise<void> {
    return this.reminders.act(key, action);
  }

  @Post(':taskId/snooze')
  @HttpCode(200)
  @ApiOperation({ summary: 'Adiar o lembrete por uma hora' })
  snooze(@Param('taskId') taskId: string) {
    return this.reminders.snooze(taskId);
  }
}
