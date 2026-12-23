import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { ConversationQueryDto, DebriefAnswerDto } from './dto/mirror.dto';
import { DebriefService } from './services/debrief.service';

/** Espelho Metacognitivo (Fase 15B). Quem pede vem da sessão: nenhuma rota recebe `:userId` (ADR-025). */
@ApiTags('mirror')
@Controller('mirror')
export class MirrorController {
  constructor(private readonly debrief: DebriefService) {}

  @Get('conversation')
  @ApiOperation({ summary: 'A conversa do dia, se alguma tarefa concluída fugiu do plano' })
  async conversation(@CurrentUser() userId: string, @Query() query: ConversationQueryDto) {
    return { conversation: await this.debrief.conversation(userId, query.day) };
  }

  @Post('conversation')
  @ApiOperation({ summary: 'Guardar as respostas da conversa; sem nenhuma, ela conta como pulada' })
  answer(@CurrentUser() userId: string, @Body() body: DebriefAnswerDto) {
    return this.debrief.answer(userId, body);
  }
}
