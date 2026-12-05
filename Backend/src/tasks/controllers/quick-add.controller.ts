import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { QuickAddAiService } from '../../ai/services/tasks/quick-add-ai.service';
import { SettingsService } from '../../settings/settings.service';
import { QuickAddParseDto } from '../dto/quick-add/quick-add-parse.dto';
import { CurrentUser } from '../../shared/user/current-user.decorator';

@ApiTags('tasks')
@Controller('tasks')
export class QuickAddController {
  constructor(
    private readonly quickAddAi: QuickAddAiService,
    private readonly settingsService: SettingsService,
  ) {}

  @Post('quick-add/parse')
  @ApiOperation({
    summary: 'Interpretar uma frase do Quick Add com IA',
    description:
      'Devolve um rascunho de tarefa. Se a IA não puder ser usada (limite diário, crédito ou erro), responde ' +
      '`available: false` com o motivo e o cliente segue com as regras locais. A IA nunca cria a tarefa.',
  })
  async parse(@Body() dto: QuickAddParseDto, @CurrentUser() userId: string) {
    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    const maxPerDay = settings?.quickAddAiMaxPerDay ?? 30;
    return this.quickAddAi.parse(
      { text: dto.text, today: dto.today, projects: dto.projects, userId },
      maxPerDay,
    );
  }
}
