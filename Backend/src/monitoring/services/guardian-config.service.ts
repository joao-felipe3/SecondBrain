import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { UpdateGuardianConfigDto } from '../dto/guardian.dto';
import {
  defaultDopamineCategories,
  normalizeSources,
  type DopamineCategoryConfig,
} from '../rules/dopamine-sources.util';
import type { PrivacyMatchType } from '../rules/signal-sanitizer.util';
import type { IfThenAction, IfThenTrigger } from '../schemas/if-then-rule.schema';
import { GuardianConfig } from '../schemas/guardian-config.schema';

export interface GuardianConfigView {
  categories: DopamineCategoryConfig[];
  shareDetails: boolean;
}

/** O que o cliente do computador lê a cada sincronização. Com `active: false`, ele não observa nada. */
export interface GuardianSyncView extends GuardianConfigView {
  active: boolean;
  /** Whitelist: o que as regras de privacidade mandam não gravar ou marcam como produtivo. */
  ignored: Array<{ matchType: PrivacyMatchType; pattern: string }>;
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
  constructor(@InjectModel(GuardianConfig.name) private readonly model: Model<GuardianConfig>) {}

  /** A configuração salva sobre os padrões: categoria que ainda não foi mexida vem com a lista inicial. */
  async get(userId: string): Promise<GuardianConfigView> {
    const saved = await this.model
      .findOne({ userId: String(userId) })
      .lean()
      .exec();
    const byId = new Map((saved?.categories ?? []).map((c) => [c.id, c]));
    return {
      categories: defaultDopamineCategories().map((base) => ({ ...base, ...byId.get(base.id) })),
      shareDetails: saved?.shareDetails === true,
    };
  }

  /** Só o que veio muda; as outras categorias ficam como estão. */
  async update(userId: string, patch: UpdateGuardianConfigDto): Promise<GuardianConfigView> {
    const current = await this.get(userId);
    const changes = new Map((patch.categories ?? []).map((c) => [c.id, c]));
    const next: GuardianConfigView = {
      shareDetails: patch.shareDetails ?? current.shareDetails,
      categories: current.categories.map((category) => {
        const change = changes.get(category.id);
        if (!change) return category;
        return {
          id: category.id,
          enabled: change.enabled ?? category.enabled,
          sources: change.sources ? normalizeSources(change.sources) : category.sources,
          dailyQuotaMinutes:
            change.dailyQuotaMinutes === undefined
              ? category.dailyQuotaMinutes
              : change.dailyQuotaMinutes,
        };
      }),
    };
    await this.model
      .findOneAndUpdate({ userId: String(userId) }, { $set: next }, { upsert: true })
      .exec();
    return next;
  }
}
