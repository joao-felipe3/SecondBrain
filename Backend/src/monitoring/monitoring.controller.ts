import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  RecordSignalDto,
  SignalFeedbackDto,
  SignalsQueryDto,
  TogglePauseDto,
  UpsertPrivacyRuleDto,
} from './dto/monitoring.dto';
import { MonitoringPrivacyService } from './services/monitoring-privacy.service';
import {
  MonitoringSignalsService,
  type RecordSignalOutcome,
} from './services/monitoring-signals.service';

@ApiTags('monitoring')
@Controller('monitoring')
export class MonitoringController {
  constructor(
    private readonly privacy: MonitoringPrivacyService,
    private readonly signals: MonitoringSignalsService,
  ) {}

  @Get(':userId/status')
  @ApiOperation({ summary: 'Estado atual do monitoramento e intervalo configurado' })
  getStatus(@Param('userId') userId: string) {
    return this.signals.getStatus(userId);
  }

  @Post(':userId/toggle-pause')
  @ApiOperation({ summary: 'Pausar ou retomar o monitoramento em 1 clique' })
  togglePause(@Param('userId') userId: string, @Body() body: TogglePauseDto) {
    return this.signals.togglePause(userId, body?.paused);
  }

  @Get(':userId/privacy-rules')
  @ApiOperation({ summary: 'Listar regras de Allowlist/Denylist de monitoramento' })
  listPrivacyRules(@Param('userId') userId: string): Promise<Array<Record<string, unknown>>> {
    return this.privacy.listRules(userId) as unknown as Promise<Array<Record<string, unknown>>>;
  }

  @Post(':userId/privacy-rules')
  @ApiOperation({ summary: 'Criar ou atualizar regra de privacidade (Gravar? / Enviar à IA?)' })
  upsertPrivacyRule(
    @Param('userId') userId: string,
    @Body() body: UpsertPrivacyRuleDto,
  ): Promise<Record<string, unknown> | null> {
    return this.privacy.upsertRule(userId, body) as unknown as Promise<Record<string, unknown> | null>;
  }

  @Delete(':userId/privacy-rules/:ruleId')
  @ApiOperation({ summary: 'Remover regra de privacidade' })
  removePrivacyRule(@Param('userId') userId: string, @Param('ruleId') ruleId: string) {
    return this.privacy.removeRule(userId, ruleId);
  }

  @Get(':userId/signals')
  @ApiOperation({ summary: 'Listar sinais de contexto sanitizados recentes' })
  listSignals(
    @Param('userId') userId: string,
    @Query() query: SignalsQueryDto,
  ): Promise<Array<Record<string, unknown>>> {
    return this.signals.listSignals(userId, query.limit) as unknown as Promise<
      Array<Record<string, unknown>>
    >;
  }

  @Post(':userId/signals')
  @ApiOperation({ summary: 'Registrar sinal de contexto sanitizado (manual, app ou os-guardian)' })
  recordSignal(
    @Param('userId') userId: string,
    @Body() body: RecordSignalDto,
  ): Promise<RecordSignalOutcome> {
    return this.signals.recordSignal(userId, body);
  }

  @Patch(':userId/signals/:signalId/feedback')
  @ApiOperation({ summary: 'Corrigir classificação de um sinal e opcionalmente criar regra local' })
  feedbackSignal(
    @Param('userId') userId: string,
    @Param('signalId') signalId: string,
    @Body() body: SignalFeedbackDto,
  ): Promise<Record<string, unknown>> {
    return this.signals.feedbackSignal(userId, signalId, body);
  }
}
