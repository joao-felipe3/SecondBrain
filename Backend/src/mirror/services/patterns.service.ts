import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import type { MomentFacts } from '../../journal/rules/moment-facts.util';
import { TaskHistoryService, type TaskEntry } from '../../journal/services/task-history.service';
import { IfThenRulesService } from '../../monitoring/services/if-then-rules.service';
import { copingRuleFor } from '../rules/coping.util';
import type { Way } from '../rules/debrief.util';
import { PATTERN_TUNING, findPatterns, type Pattern } from '../rules/patterns.util';
import { Debrief } from '../schemas/debrief.schema';
import { PatternChoice } from '../schemas/pattern-choice.schema';
import { StartHelp } from '../schemas/start-help.schema';

const DAY_MS = 86_400_000;

export interface PatternView extends Pattern {
  /** A regra proposta, por extenso. */
  rule: string;
  ruleActive: boolean;
}

export interface PatternsView {
  windowDays: number;
  minCount: number;
  /** Conversas respondidas no período: diz quanto falta para haver padrão. */
  conversations: number;
  patterns: PatternView[];
  /** O que a pessoa disse que ajudou, do mais citado para o menos (item 18). */
  helped: Array<{ way: Way; count: number }>;
}

@Injectable()
export class PatternsService {
  constructor(
    @InjectModel(Debrief.name) private readonly debriefs: Model<Debrief>,
    @InjectModel(PatternChoice.name) private readonly choices: Model<PatternChoice>,
    @InjectModel(StartHelp.name) private readonly helps: Model<StartHelp>,
    private readonly history: TaskHistoryService,
    private readonly rules: IfThenRulesService,
    private readonly character: CharacterService,
  ) {}

  /** "Não estava claro o que fazer" virou padrão, e a pessoa não o deixou de lado? (item 16) */
  async unclearRepeats(userId: string, now: Date = new Date()): Promise<{ repeats: boolean }> {
    const [{ patterns }, choices] = await Promise.all([
      this.find(userId, now),
      this.choices.find({ userId: { $eq: userId } }).lean(),
    ]);
    const hidden = hiddenKeys(choices, this.since(now));
    return { repeats: patterns.some(({ topic, key }) => topic === 'unclear' && !hidden.has(key)) };
  }

  async view(userId: string, now: Date = new Date()): Promise<PatternsView> {
    const [{ patterns, answered }, choices, rules, started] = await Promise.all([
      this.find(userId, now),
      this.choices.find({ userId: { $eq: userId } }).lean(),
      this.rules.list(userId),
      this.helps
        .find({ userId: { $eq: userId }, helped: true, chosenAt: { $gte: this.since(now) } })
        .lean(),
    ]);
    const activeRules = new Set(rules.filter((rule) => rule.enabled).map((rule) => String(rule._id)));
    const byKey = new Map(choices.map((choice) => [choice.key, choice]));
    const hidden = hiddenKeys(choices, this.since(now));
    const helped = new Map<Way, number>();
    // o que ela disse na conversa do fim do dia e na ajuda para começar
    for (const way of [...answered.map(({ worked }) => worked), ...started.map((help) => help.way)]) {
      if (way) helped.set(way, (helped.get(way) ?? 0) + 1);
    }
    return {
      windowDays: PATTERN_TUNING.windowDays,
      minCount: PATTERN_TUNING.minCount,
      conversations: answered.length,
      patterns: patterns
        .filter((pattern) => !hidden.has(pattern.key))
        // o corte vem depois: um padrão dispensado não ocupa o lugar de outro
        .slice(0, PATTERN_TUNING.maxShown)
        .map((pattern) => ({
          ...pattern,
          rule: copingRuleFor(pattern).text,
          ruleActive: activeRules.has(byKey.get(pattern.key)?.ruleId ?? ''),
        })),
      helped: [...helped].map(([way, count]) => ({ way, count })).sort((a, b) => b.count - a.count),
    };
  }

  /** A pessoa confirmou: só agora a proposta vira uma regra ativa. */
  async confirmRule(userId: string, key: string, now: Date = new Date()): Promise<{ ruleId: string }> {
    const pattern = await this.require(userId, key, now);
    const { name, trigger, action } = copingRuleFor(pattern);
    const existing = await this.rules.list(userId);
    // dois padrões podem pedir a mesma regra, e dois toques não criam duas
    const same = existing.find(
      (rule) => rule.name === name && rule.trigger.type === trigger.type && rule.enabled,
    );
    const rule = same ?? (await this.rules.create(userId, { name, trigger, action }));
    const ruleId = String(rule._id);
    await this.choose(userId, key, { status: 'rule', ruleId, chosenAt: now });
    return { ruleId };
  }

  async dismiss(userId: string, key: string, now: Date = new Date()): Promise<{ dismissed: true }> {
    await this.require(userId, key, now);
    await this.choose(userId, key, { status: 'dismissed', ruleId: null, chosenAt: now });
    return { dismissed: true };
  }

  async require(userId: string, key: string, now: Date = new Date()): Promise<Pattern> {
    const pattern = (await this.find(userId, now)).patterns.find((found) => found.key === key);
    if (!pattern) throw new NotFoundException('Este padrão não aparece mais.');
    return pattern;
  }

  private async choose(
    userId: string,
    key: string,
    choice: Pick<PatternChoice, 'status' | 'ruleId' | 'chosenAt'>,
  ): Promise<void> {
    await this.choices.updateOne(
      { userId: { $eq: userId }, key: { $eq: key } },
      { $set: choice },
      { upsert: true },
    );
  }

  private since = (now: Date) => new Date(now.getTime() - PATTERN_TUNING.windowDays * DAY_MS);

  private async find(userId: string, now: Date) {
    const since = this.since(now);
    // o fim do intervalo é aberto, e algo pode ter acontecido neste mesmo instante
    const end = new Date(now.getTime() + 1);
    const tz = await this.character.tzOf(userId);
    const [answered, postponed, completed] = await Promise.all([
      this.debriefs
        .find({
          userId: { $eq: userId },
          skipped: false,
          day: { $gte: localDayKey(since, tz) },
        })
        .lean(),
      this.history.between(userId, 'postponed', since, end),
      this.history.between(userId, 'completed', since, end),
    ]);
    const talks = answered.flatMap(({ bottleneck, facts }) =>
      bottleneck && facts ? [{ bottleneck: bottleneck, facts }] : [],
    );
    return {
      answered,
      patterns: findPatterns(talks, onePerDay(postponed, tz), onePerDay(completed, tz)),
    };
  }
}

/** "Deixar pra lá" vale por um período inteiro; depois, se continuar acontecendo, o padrão aparece de novo. */
const hiddenKeys = (
  choices: ReadonlyArray<Pick<PatternChoice, 'key' | 'status' | 'chosenAt'>>,
  since: Date,
): Set<string> =>
  new Set(
    choices.flatMap(({ key, status, chosenAt }) =>
      status === 'dismissed' && chosenAt >= since ? [key] : [],
    ),
  );

/** Mexer três vezes na mesma data, no mesmo dia, é um adiamento só. */
function onePerDay(entries: readonly TaskEntry[], tz: number): MomentFacts[] {
  const seen = new Map<string, MomentFacts>();
  for (const { taskId, at, facts } of entries) {
    if (facts) seen.set(`${taskId}:${localDayKey(at, tz)}`, facts);
  }
  return [...seen.values()];
}
