import { Body, Controller, Headers, HttpCode, Param, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../shared/auth/public.decorator';
import { ReminderActionDto, ReminderEffortDto } from './reminders.dto';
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
  async act(
    @Body() { key, action }: ReminderActionDto,
    @Headers('x-ask-effort') askEffort: string | undefined,
    @Res({ passthrough: true }) response: { status(code: number): unknown },
  ): Promise<{ rpeKey: string } | undefined> {
    const rpeKey = await this.reminders.act(key, action, new Date(), askEffort === '1');
    if (!rpeKey) return undefined;
    response.status(200);
    return { rpeKey };
  }

  @Post('effort')
  @Public() // idem, a chave que o "Concluir" devolveu
  @HttpCode(204)
  @ApiOperation({ summary: 'A nota de esforço respondida no aviso ou no widget' })
  async rate(@Body() { key, rpe }: ReminderEffortDto): Promise<void> {
    await this.reminders.rate(key, rpe);
  }

  @Post(':taskId/snooze')
  @HttpCode(200)
  @ApiOperation({ summary: 'Adiar o lembrete por uma hora' })
  snooze(@Param('taskId') taskId: string) {
    return this.reminders.snooze(taskId);
  }
}
