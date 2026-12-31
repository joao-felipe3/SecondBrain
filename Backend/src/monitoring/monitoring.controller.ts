import { Body, Controller, Delete, Get, Optional, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateIfThenRuleDto,
  EmaSummaryQueryDto,
  RecordEmaDto,
  RecordSignalDto,
  SignalFeedbackDto,
  SignalsQueryDto,
  SnoozeInterventionDto,
  TogglePauseDto,
  UpdateIfThenRuleDto,
  UpsertPrivacyRuleDto,
} from './dto/monitoring.dto';
import {
  DraftIfThenRuleDto,
  GuardianChoiceDto,
  GuardianFocusDto,
  GuardianHistoryQueryDto,
  GuardianSyncQueryDto,
  ReleaseEscalationDto,
  UpdateGuardianConfigDto,
} from './dto/guardian.dto';
import type { GuardianEscalationSyncView } from './rules/daily-escalation.util';
import { EmaService } from './services/ema.service';
import {
  GuardianConfigService,
  type GuardianConfigView,
  type GuardianSyncView,
} from './services/guardian-config.service';
import { fixedAllowlistItems, withFrozen } from './rules/focus-contract.util';
import type { DopamineCategoryId } from './rules/dopamine-sources.util';
import type { GuardianWeek } from './rules/guardian-report.util';
import { SourceUnlockService } from './services/source-unlock.service';
import { FocusContractService } from './services/focus-contract.service';
import { GuardianReportService, type GuardianHistoryItem } from './services/guardian-report.service';
import { GuardianSignalsService } from './services/guardian-signals.service';
import { hideGuardianTexts } from './rules/private-mode.util';
import { GuardianFocusService, type GuardianFocusView } from './services/guardian-focus.service';
import { GuardianDevice } from '../shared/auth/guardian-device.decorator';
import { ProtectedWindowService } from '../shared/protected-window/protected-window.service';
import { GuardianProgressService } from '../progress/services/guardian-progress.service';
import { SettingsService } from '../settings/settings.service';
import { IfThenRulesService } from './services/if-then-rules.service';
import { InterventionEngineService } from './services/intervention-engine.service';
import { MonitoringPrivacyService } from './services/monitoring-privacy.service';
import {
  MonitoringSignalsService,
  type RecordSignalOutcome,
} from './services/monitoring-signals.service';
import { RuleDraftService, type RuleDraftView } from './services/rule-draft.service';

@ApiTags('monitoring')
@Controller('monitoring')
export class MonitoringController {
  constructor(
    private readonly privacy: MonitoringPrivacyService,
    private readonly signals: MonitoringSignalsService,
    private readonly ifThen: IfThenRulesService,
    private readonly interventions: InterventionEngineService,
    private readonly ema: EmaService,
    private readonly guardian: GuardianConfigService,
    private readonly ruleDraft: RuleDraftService,
    private readonly focus: GuardianFocusService,
    private readonly guardianSignals: GuardianSignalsService,
    private readonly guardianReport: GuardianReportService,
    private readonly contracts: FocusContractService,
    private readonly settings: SettingsService,
    private readonly work: GuardianProgressService,
    private readonly unlock: SourceUnlockService,
    @Optional() private readonly protectedWindows?: ProtectedWindowService,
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
  async upsertPrivacyRule(
    @Param('userId') userId: string,
    @Body() body: UpsertPrivacyRuleDto,
  ): Promise<Record<string, unknown> | null> {
    await this.contracts.frozenLists(userId);
    return this.privacy.upsertRule(userId, body) as unknown as Promise<Record<string, unknown> | null>;
  }

  @Delete(':userId/privacy-rules/:ruleId')
  @ApiOperation({ summary: 'Remover regra de privacidade' })
  async removePrivacyRule(@Param('userId') userId: string, @Param('ruleId') ruleId: string) {
    await this.contracts.frozenLists(userId);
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

  @GuardianDevice()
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
  async feedbackSignal(
    @Param('userId') userId: string,
    @Param('signalId') signalId: string,
    @Body() body: SignalFeedbackDto,
  ): Promise<Record<string, unknown>> {
    if (body.createRule) await this.contracts.frozenLists(userId);
    return this.signals.feedbackSignal(userId, signalId, body);
  }

  @Get(':userId/guardian')
  @ApiOperation({ summary: 'Fontes de dopamina e cotas do Guardião do OS' })
  getGuardian(@Param('userId') userId: string): Promise<GuardianConfigView> {
    return this.guardian.get(userId);
  }

  @GuardianDevice()
  @Get(':userId/guardian/sync')
  @ApiOperation({ summary: 'Tudo o que o cliente do Guardião precisa, numa leitura só' })
  async syncGuardian(
    @Param('userId') userId: string,
    @Query() query: GuardianSyncQueryDto,
  ): Promise<GuardianSyncView> {
    const [
      status,
      config,
      escalation,
      rules,
      ignored,
      focus,
      settings,
      usage,
      contract,
      frozen,
      workLinks,
      documents,
      lock,
      protectedWindow,
    ] = await Promise.all([
      this.signals.getStatus(userId),
      this.guardian.get(userId),
      this.guardian.escalationState(userId, query.tzOffsetMinutes ?? 0),
      this.ifThen.listForGuardian(userId),
      this.privacy.listIgnoredByGuardian(userId),
      this.focus.current(userId),
      this.settings.getSettings(userId),
      this.guardianSignals.usageOf(userId, query.tzOffsetMinutes ?? 0),
      this.contracts.forGuardian(userId),
      this.contracts.frozenLists(userId),
      this.work.workLinks(userId),
      this.work.documents(userId),
      this.unlock.forGuardian(
        userId,
        query.client === 'phone'
          ? null
          : {
              extension: query.extension ? query.extension === 'on' : null,
              paused: query.paused === 'on',
            },
      ),
      this.protectedWindows?.isActiveAt(userId) ??
        Promise.resolve({ active: false, until: null, silenceGuardian: false, muteWorkNotices: false }),
    ]);
    const sync = {
      active: status.monitoringEnabled && !status.monitoringPaused,
      ...config,
      escalation,
      categories: withFrozen(config.categories, frozen),
      focus,
      contract,
      lock,
      protectedWindow: {
        active: protectedWindow.active,
        until: protectedWindow.until,
        untilMs: protectedWindow.until ? Date.parse(protectedWindow.until) : null,
        silenceDistractions: protectedWindow.silenceGuardian,
      },
      fixedAllowlist: fixedAllowlistItems(),
      usage,
      breakDomains: settings.breakBlockedDomains ?? [],
      activeWindows: await this.guardian.windowsFor(userId, config.schedule, query.tzOffsetMinutes ?? 0),
      ignored: frozen?.ignored ?? ignored,
      workLinks,
      documents,
      rules: rules.map(({ _id, name, trigger, action, cooldownMinutes }) => ({
        id: String(_id),
        name,
        trigger,
        action,
        cooldownMinutes,
      })),
    };
    return settings.privateMode ? hideGuardianTexts(sync) : sync;
  }

  @Get(':userId/guardian/usage')
  @ApiOperation({ summary: 'Segundos de hoje em cada categoria de fonte' })
  async guardianUsage(
    @Param('userId') userId: string,
    @Query() query: GuardianSyncQueryDto,
  ): Promise<{ usage: Partial<Record<DopamineCategoryId, number>> }> {
    return { usage: await this.guardianSignals.usageOf(userId, query.tzOffsetMinutes ?? 0) };
  }

  @Get(':userId/guardian/escalation')
  @ApiOperation({ summary: 'Nível atual da escalada no dia por categoria (Fase 13, item 15)' })
  guardianEscalation(
    @Param('userId') userId: string,
    @Query() query: GuardianSyncQueryDto,
  ): Promise<GuardianEscalationSyncView> {
    return this.guardian.escalationState(userId, query.tzOffsetMinutes ?? 0);
  }

  @GuardianDevice()
  @Post(':userId/guardian/escalation/emergency')
  @ApiOperation({ summary: 'Emergência: liberar a escalada no dia até o dia seguinte' })
  releaseEscalation(
    @Param('userId') userId: string,
    @Body() body: ReleaseEscalationDto,
  ): Promise<GuardianEscalationSyncView> {
    return this.guardian.releaseEscalation(userId, body ?? {});
  }

  @Get(':userId/guardian/report')
  @ApiOperation({
    summary: 'Relatório do Guardião nos últimos 7 dias, com no máximo uma sugestão de regra',
  })
  weeklyGuardianReport(
    @Param('userId') userId: string,
    @Query() query: GuardianSyncQueryDto,
  ): Promise<GuardianWeek> {
    return this.guardianReport.week(userId, query.tzOffsetMinutes ?? 0);
  }

  @Get(':userId/guardian/history')
  @ApiOperation({ summary: 'O que o Guardião fez, do mais novo para o mais antigo' })
  guardianHistory(
    @Param('userId') userId: string,
    @Query() query: GuardianHistoryQueryDto,
  ): Promise<GuardianHistoryItem[]> {
    return this.guardianReport.history(userId, query.limit);
  }

  @Post(':userId/guardian/focus')
  @ApiOperation({ summary: 'Avisar que uma sessão do cronômetro começou, pausou ou acabou' })
  async announceFocus(
    @Param('userId') userId: string,
    @Body() body: GuardianFocusDto,
  ): Promise<{ focus: GuardianFocusView | null }> {
    const focus = await this.focus.announce(userId, body);
    if (focus?.phase === 'focus') await this.unlock.onFocus(userId);
    return { focus };
  }

  @GuardianDevice()
  @Post(':userId/guardian/interventions')
  @ApiOperation({ summary: 'Registrar o que a pessoa escolheu na tela da intenção do Guardião' })
  recordGuardianChoice(
    @Param('userId') userId: string,
    @Body() body: GuardianChoiceDto,
  ): Promise<Record<string, unknown> | null> {
    const saved =
      body.phase === 'contract' && !body.ruleId
        ? this.contracts.recordChoice(userId, body)
        : this.ifThen.recordGuardianChoice(userId, body);
    return saved as unknown as Promise<Record<string, unknown> | null>;
  }

  @Patch(':userId/guardian')
  @ApiOperation({ summary: 'Atualizar fontes, cotas ou o opt-in de detalhes do Guardião' })
  async updateGuardian(
    @Param('userId') userId: string,
    @Body() body: UpdateGuardianConfigDto,
  ): Promise<GuardianConfigView> {
    await this.contracts.frozenLists(userId);
    return this.guardian.update(userId, body);
  }

  @Post(':userId/if-then-rules/draft')
  @ApiOperation({ summary: 'Montar o rascunho de uma regra Se-Então a partir de uma frase, sem salvar' })
  draftIfThenRule(
    @Param('userId') userId: string,
    @Body() body: DraftIfThenRuleDto,
  ): Promise<RuleDraftView> {
    return this.ruleDraft.draft(userId, body.text);
  }

  @Get(':userId/if-then-rules')
  @ApiOperation({ summary: 'Listar regras Se-Então de monitoramento' })
  listIfThenRules(@Param('userId') userId: string): Promise<Array<Record<string, unknown>>> {
    return this.ifThen.list(userId) as unknown as Promise<Array<Record<string, unknown>>>;
  }

  @Post(':userId/if-then-rules')
  @ApiOperation({ summary: 'Criar regra Se-Então estruturada' })
  createIfThenRule(
    @Param('userId') userId: string,
    @Body() body: CreateIfThenRuleDto,
  ): Promise<Record<string, unknown>> {
    return this.ifThen.create(userId, body) as unknown as Promise<Record<string, unknown>>;
  }

  @Patch(':userId/if-then-rules/:ruleId')
  @ApiOperation({ summary: 'Atualizar regra Se-Então' })
  updateIfThenRule(
    @Param('userId') userId: string,
    @Param('ruleId') ruleId: string,
    @Body() body: UpdateIfThenRuleDto,
  ): Promise<Record<string, unknown> | null> {
    return this.ifThen.update(userId, ruleId, body) as unknown as Promise<Record<
      string,
      unknown
    > | null>;
  }

  @Delete(':userId/if-then-rules/:ruleId')
  @ApiOperation({ summary: 'Remover regra Se-Então' })
  removeIfThenRule(@Param('userId') userId: string, @Param('ruleId') ruleId: string) {
    return this.ifThen.remove(userId, ruleId);
  }

  @Get(':userId/interventions')
  @ApiOperation({ summary: 'Listar intervenções leves pendentes' })
  listInterventions(@Param('userId') userId: string): Promise<Array<Record<string, unknown>>> {
    return this.interventions.listPending(userId) as unknown as Promise<Array<Record<string, unknown>>>;
  }

  @Post(':userId/interventions/:interventionId/snooze')
  @ApiOperation({ summary: 'Adiar intervenção leve (padrão 60 min)' })
  snoozeIntervention(
    @Param('userId') userId: string,
    @Param('interventionId') interventionId: string,
    @Body() body: SnoozeInterventionDto,
  ): Promise<Record<string, unknown> | null> {
    return this.interventions.snooze(
      userId,
      interventionId,
      body?.minutes ?? 60,
    ) as unknown as Promise<Record<string, unknown> | null>;
  }

  @Post(':userId/interventions/:interventionId/dismiss')
  @ApiOperation({ summary: 'Dispensar intervenção leve' })
  dismissIntervention(
    @Param('userId') userId: string,
    @Param('interventionId') interventionId: string,
  ): Promise<Record<string, unknown> | null> {
    return this.interventions.updateStatus(
      userId,
      interventionId,
      'dismissed',
    ) as unknown as Promise<Record<string, unknown> | null>;
  }

  @Post(':userId/interventions/:interventionId/accept')
  @ApiOperation({ summary: 'Aceitar intervenção leve (retomar missão / sprint de 5 min)' })
  acceptIntervention(
    @Param('userId') userId: string,
    @Param('interventionId') interventionId: string,
  ): Promise<Record<string, unknown> | null> {
    return this.interventions.updateStatus(
      userId,
      interventionId,
      'accepted',
    ) as unknown as Promise<Record<string, unknown> | null>;
  }

  @Post(':userId/ema')
  @ApiOperation({ summary: 'Registrar check-in ultrarrápido EMA (5–10s)' })
  recordEma(
    @Param('userId') userId: string,
    @Body() body: RecordEmaDto,
  ): Promise<Record<string, unknown>> {
    return this.ema.recordCheckin(userId, body) as unknown as Promise<Record<string, unknown>>;
  }

  @Get(':userId/ema/summary')
  @ApiOperation({ summary: 'Resumo e correlações EMA × Produtividade' })
  getEmaSummary(
    @Param('userId') userId: string,
    @Query() query: EmaSummaryQueryDto,
  ): Promise<Record<string, unknown>> {
    return this.ema.getSummary(userId, query.days, query.tzOffsetMinutes);
  }
}
