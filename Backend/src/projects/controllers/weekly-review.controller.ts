import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { WeeklyReviewQueryDto } from '../dto/day-plan.dto';
import { WeeklyReviewService } from '../services/planning/weekly-review.service';

@ApiTags('weekly-review')
@Controller('weekly-review')
export class WeeklyReviewController {
  constructor(private readonly weeklyReview: WeeklyReviewService) {}

  @Get()
  @ApiOperation({
    summary: 'Retrospectiva da semana e ritmo dos projetos para a revisão semanal',
    description:
      'Recebe o último dia da semana (o dia local do cliente) e o fuso. Devolve o que foi concluído, o foco por ' +
      'dia e por projeto, e o ritmo de cada projeto com meta (previsão de término e horas da semana contra a meta).',
  })
  getSummary(@Query() query: WeeklyReviewQueryDto) {
    return this.weeklyReview.getSummary(query);
  }
}
