import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { DocumentView, WorkLinkView } from '../../progress/services/guardian-progress.service';
import type { UpdateGuardianConfigDto } from '../dto/guardian.dto';
import {
  defaultDopamineCategories,
  normalizeSources,
  MAX_YOUTUBE_STUDY_CHANNELS,
  type DopamineCategoryConfig,
  type DopamineCategoryId,
} from '../rules/dopamine-sources.util';
import { normalizeYoutubeChannels } from '../rules/youtube-channel.util';
import type { ContractSyncView } from '../rules/focus-contract.util';
import type { PrivacyMatchType } from '../rules/signal-sanitizer.util';
import type { IfThenAction, IfThenTrigger } from '../schemas/if-then-rule.schema';
import { RoutineService } from '../../routine/routine.service';
import {
  activeWindows,
  DEFAULT_SCHEDULE,
  type ActiveWindow,
  type GuardianSchedule,
} from '../rules/guardian-schedule.util';
import {
  DEFAULT_SOFT_BLOCK,
  GuardianConfig,
  type GuardianSoftBlock,
} from '../schemas/guardian-config.schema';
import type { GuardianFocusView } from './guardian-focus.service';
import type { SourceLockSync } from './source-unlock.service';

export interface GuardianConfigView {
  softBlock: GuardianSoftBlock;
  schedule: GuardianSchedule;
  categories: DopamineCategoryConfig[];
  studyChannels: string[];
  shareDetails: boolean;
}

/** O que o cliente do computador lê a cada sincronização. Com `active: false`, ele não observa nada. */
export interface GuardianSyncView extends GuardianConfigView {
  active: boolean;
  /** A sessão do cronômetro que está rodando, ou `null`. */
  focus: GuardianFocusView | null;
  /** O contrato de foco que vale agora ou o próximo. */
  contract: ContractSyncView | null;
  /** A trava das fontes e os passes, ou `null` sem trava nestes dias. */
  lock: SourceLockSync | null;
  /** O que um contrato nunca cobre nem bloqueia. */
  fixedAllowlist: Array<{ matchType: PrivacyMatchType; pattern: string }>;
  /** Segundos de hoje por categoria, para o contador da cota. */
  usage: Partial<Record<DopamineCategoryId, number>>;
  /** Sites da Pausa Limpa, cobertos só nas pausas. */
  breakDomains: string[];
  /** Quando ele pode intervir, de ontem a amanhã; `null` = a qualquer hora. */
  activeWindows: ActiveWindow[] | null;
  /** Whitelist: o que as regras de privacidade mandam não gravar ou marcam como produtivo. */
  ignored: Array<{ matchType: PrivacyMatchType; pattern: string }>;
  /** Vínculos de tarefa que ele reconhece; vazio com a fonte "Guardião" desligada (Fase 15A). */
  workLinks: WorkLinkView[];
  /** Arquivos em que ele conta palavras; vazio com a fonte "Documentos" desligada. */
  documents: DocumentView[];
  rules: Array<{
    id: string;
    name: string;
    trigger: IfThenTrigger;
    action: IfThenAction;
    cooldownMinutes: number;
  }>;
}

@Injectable()
export class GuardianConfigService {
  constructor(
    @InjectModel(GuardianConfig.name) private readonly model: Model<GuardianConfig>,
    private readonly routine: RoutineService,
  ) {}

  /** As janelas em que o Guardião pode intervir, já com a rotina e as exceções dela. */
  async windowsFor(
    userId: string,
    schedule: GuardianSchedule,
    tzOffsetMinutes: number,
    now: Date = new Date(),
  ): Promise<ActiveWindow[] | null> {
    const blocks = schedule.mode === 'routine' ? await this.routine.list(userId) : [];
    return activeWindows(schedule, blocks, now, tzOffsetMinutes);
  }

  /** A configuração salva sobre os padrões: categoria que ainda não foi mexida vem com a lista inicial. */
  async get(userId: string): Promise<GuardianConfigView> {
    const saved = await this.model
      .findOne({ userId: String(userId) })
      .lean()
      .exec();
    const byId = new Map((saved?.categories ?? []).map((c) => [c.id, c]));
    return {
      categories: defaultDopamineCategories().map((base) => ({ ...base, ...byId.get(base.id) })),
      studyChannels: saved?.studyChannels ?? [],
      shareDetails: saved?.shareDetails === true,
      schedule: { ...DEFAULT_SCHEDULE, ...saved?.schedule },
      softBlock: { ...DEFAULT_SOFT_BLOCK, ...saved?.softBlock },
    };
  }

  /** Só o que veio muda; as outras categorias ficam como estão. */
  async update(userId: string, patch: UpdateGuardianConfigDto): Promise<GuardianConfigView> {
    const current = await this.get(userId);
    const changes = new Map((patch.categories ?? []).map((c) => [c.id, c]));
    const next: GuardianConfigView = {
      shareDetails: patch.shareDetails ?? current.shareDetails,
      studyChannels: current.studyChannels,
      softBlock: {
        focus: patch.softBlock?.focus ?? current.softBlock.focus,
        breaks: patch.softBlock?.breaks ?? current.softBlock.breaks,
      },
      schedule: patch.schedule
        ? {
            mode: patch.schedule.mode,
            daysOfWeek: patch.schedule.daysOfWeek ?? current.schedule.daysOfWeek,
            startMinute: patch.schedule.startMinute ?? current.schedule.startMinute,
            endMinute: patch.schedule.endMinute ?? current.schedule.endMinute,
          }
        : current.schedule,
      categories: current.categories.map((category) => {
        const change = changes.get(category.id);
        if (!change) return category;
        return {
          id: category.id,
          enabled: change.enabled ?? category.enabled,
          sources: change.sources ? normalizeSources(change.sources) : category.sources,
          dailyQuotaMinutes:
            change.dailyQuotaMinutes === undefined ? category.dailyQuotaMinutes : change.dailyQuotaMinutes,
        };
      }),
    };
    if (patch.studyChannels !== undefined) {
      if (patch.studyChannels.length > MAX_YOUTUBE_STUDY_CHANNELS) {
        throw new BadRequestException(
          `Cadastre no máximo ${MAX_YOUTUBE_STUDY_CHANNELS} canais de estudo.`,
        );
      }
      next.studyChannels = normalizeYoutubeChannels(patch.studyChannels);
    }
    await this.model
      .findOneAndUpdate({ userId: String(userId) }, { $set: next }, { upsert: true })
      .exec();
    return next;
  }
}
