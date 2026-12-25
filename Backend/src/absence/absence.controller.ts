import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { ComebackDto, LocalDayDto, MarkAbsenceDto } from './absence.dto';
import { AbsenceService } from './absence.service';

@ApiTags('absences')
@Controller('absences')
export class AbsenceController {
  constructor(private readonly absences: AbsenceService) {}

  @Get()
  @ApiOperation({ summary: 'Os períodos de ausência e a volta que ainda espera resposta' })
  view(@CurrentUser() userId: string) {
    return this.absences.view(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Marcar um período de ausência, mesmo que já tenha passado' })
  mark(@CurrentUser() userId: string, @Body() body: MarkAbsenceDto) {
    return this.absences.mark(userId, body);
  }

  @Post('visit')
  @HttpCode(200)
  @ApiOperation({ summary: 'O app foi aberto: vê se é uma volta depois de dias sem uso' })
  visit(@CurrentUser() userId: string, @Body() body: LocalDayDto) {
    return this.absences.visit(userId, body.tzOffsetMinutes);
  }

  @Post('comeback')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reagendar, escolher os focos e recomeçar' })
  comeBack(@CurrentUser() userId: string, @Body() body: ComebackDto) {
    return this.absences.comeBack(userId, body);
  }

  @Post('comeback/dismiss')
  @HttpCode(200)
  @ApiOperation({ summary: '"Agora não" na tela da volta' })
  dismiss(@CurrentUser() userId: string) {
    return this.absences.dismiss(userId);
  }

  @Post(':id/end')
  @HttpCode(200)
  @ApiOperation({ summary: '"Voltei antes": a ausência termina ontem' })
  end(@CurrentUser() userId: string, @Param('id') id: string, @Body() body: LocalDayDto) {
    return this.absences.end(userId, id, body.tzOffsetMinutes);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Apagar um período; a vida e a sequência que ele devolveu ficam' })
  remove(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.absences.remove(userId, id);
  }
}
