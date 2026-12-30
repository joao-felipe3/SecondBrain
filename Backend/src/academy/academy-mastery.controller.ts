import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { AcademyMasteryService } from './academy-mastery.service';

@ApiTags('academy')
@Controller('academy')
export class AcademyMasteryController {
  constructor(private readonly mastery: AcademyMasteryService) {}

  @Get('tracks/:id/progress')
  @ApiOperation({
    summary: 'Painel de progresso, proficiência por módulo e vínculo com a Árvore de Habilidades',
  })
  getTrackProgress(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.mastery.getTrackProgress(userId, id);
  }

  @Post('tracks/:id/progress/assess')
  @ApiOperation({
    summary: 'Estimar proficiência e lacunas via IA (respeitando privacidade) ou diagnóstico local',
  })
  assessProficiency(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.mastery.assessProficiency(userId, id);
  }

  @Get('tracks/:id/export/markdown')
  @ApiOperation({
    summary:
      'Exportar trilha completa (roadmap, resumos, flashcards, quizzes, sessões e logs) em Markdown',
  })
  exportTrackMarkdown(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.mastery.exportTrackMarkdown(userId, id);
  }

  @Get('export/markdown')
  @ApiOperation({ summary: 'Exportar todas as trilhas e logs da Academia dos Sábios em Markdown' })
  exportAllMarkdown(@CurrentUser() userId: string) {
    return this.mastery.exportAllMarkdown(userId);
  }
}
