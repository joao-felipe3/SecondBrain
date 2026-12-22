import { Injectable, Optional, UnprocessableEntityException } from '@nestjs/common';
import { generateValidated } from '../../ai/guardrails/validated-generation';
import { buildExtractRulePrompt } from '../../ai/prompts/monitoring/extract-rule.prompts';
import { GeminiExecutorService } from '../../ai/services/core/gemini-executor.service';
import { SettingsService } from '../../settings/settings.service';
import { DOPAMINE_CATEGORY_IDS } from '../rules/dopamine-sources.util';
import {
  RULE_ACTION_TYPES,
  RULE_TRIGGER_TYPES,
  actionFitsTrigger,
  isDopamineTrigger,
} from '../rules/intervention-types';
import { draftWarnings, parseRuleText, type RuleDraft } from '../rules/rule-text.util';
import { sanitizeContextSignal } from '../rules/signal-sanitizer.util';
import type { IfThenTrigger } from '../schemas/if-then-rule.schema';
import { GuardianConfigService } from './guardian-config.service';

export type RuleDraftView = RuleDraft & { source: 'local' | 'ai' };

/** Monta o rascunho de uma regra a partir de uma frase. Não salva: quem salva é a pessoa, depois de conferir. */
@Injectable()
export class RuleDraftService {
  constructor(
    private readonly config: GuardianConfigService,
    private readonly settings: SettingsService,
    @Optional() private readonly gemini?: GeminiExecutorService,
  ) {}

  async draft(userId: string, text: string): Promise<RuleDraftView> {
    const { categories } = await this.config.get(userId);
    // primeiro sem IA: só a frase que as regras locais não entendem gasta crédito
    const local = parseRuleText(text, categories);
    if (local) return { ...local, source: 'local' };

    const draft = await this.askAi(userId, text).catch(() => null);
    if (draft) return { ...draft, source: 'ai' };
    throw new UnprocessableEntityException(
      'Não entendi a regra. Tente no formato "Se eu abrir o Instagram, então ler 1 página".',
    );
  }

  private async askAi(userId: string, text: string): Promise<RuleDraft | null> {
    const { monitoringAiMaxPerDay } = await this.settings.getSettings(userId);
    if (!this.gemini || Number(monitoringAiMaxPerDay ?? 20) <= 0) return null;
    const clean = sanitizeContextSignal(text).sanitizedText;
    const answer = await generateValidated(
      this.gemini,
      'monitoring.extract-rule',
      buildExtractRulePrompt({ text: clean }),
      { responseMimeType: 'application/json', temperature: 0.1, maxOutputTokens: 512 },
    );
    if (!answer.understood) return null;

    const type = RULE_TRIGGER_TYPES.find((t) => t === answer.trigger);
    const action = RULE_ACTION_TYPES.find((a) => a === answer.action);
    const message = answer.message.trim();
    if (!type || !action || !message || !actionFitsTrigger(type, action)) return null;

    const trigger: IfThenTrigger = { type };
    if (type === 'time-of-day') {
      if (!answer.hhmm || !/^([01]\d|2[0-3]):[0-5]\d$/.test(answer.hhmm)) return null;
      trigger.hhmm = answer.hhmm;
    }
    if (isDopamineTrigger(type)) {
      trigger.category = DOPAMINE_CATEGORY_IDS.find((id) => id === answer.category);
    }
    return {
      name: answer.name.trim() || clean.slice(0, 100),
      trigger,
      action: { type: action, message },
      warnings: draftWarnings(clean, trigger),
    };
  }
}
