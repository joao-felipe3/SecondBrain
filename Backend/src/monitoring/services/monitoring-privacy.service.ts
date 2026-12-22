import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { UpsertPrivacyRuleDto } from '../dto/monitoring.dto';
import { matchPrivacyRule } from '../rules/signal-sanitizer.util';
import { MonitoringPrivacyRule } from '../schemas/monitoring-privacy-rule.schema';

@Injectable()
export class MonitoringPrivacyService {
  constructor(
    @InjectModel(MonitoringPrivacyRule.name)
    private readonly ruleModel: Model<MonitoringPrivacyRule>,
  ) {}

  async listRules(userId: string = DEFAULT_USER_ID) {
    return this.ruleModel.find({ userId }).sort({ recordSignal: 1, pattern: 1 }).lean().exec();
  }

  /** Whitelist do Guardião: o cliente ignora isto no próprio computador, sem mandar nada. */
  async listIgnoredByGuardian(userId: string) {
    const rules = await this.listRules(userId);
    return rules
      .filter((rule) => rule.recordSignal === false || rule.forcedLabel === 'productive')
      .map(({ matchType, pattern }) => ({ matchType, pattern }));
  }

  async upsertRule(
    userId: string = DEFAULT_USER_ID,
    dto: UpsertPrivacyRuleDto,
    origin: 'manual' | 'feedback' = 'manual',
  ) {
    const pattern = String(dto.pattern ?? '')
      .trim()
      .toLowerCase();
    if (!pattern) {
      throw new BadRequestException('O padrão da regra de privacidade não pode estar vazio.');
    }

    const recordSignal = dto.recordSignal !== false;
    const allowAi = recordSignal ? dto.allowAi !== false : false;
    const forcedLabel = recordSignal ? (dto.forcedLabel ?? null) : null;

    return this.ruleModel
      .findOneAndUpdate(
        { userId, pattern },
        {
          $set: {
            userId,
            pattern,
            matchType: dto.matchType ?? 'keyword',
            recordSignal,
            allowAi,
            forcedLabel,
            origin,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async removeRule(userId: string = DEFAULT_USER_ID, ruleId: string): Promise<{ deleted: true }> {
    if (!Types.ObjectId.isValid(ruleId)) {
      throw new NotFoundException('Regra de privacidade não encontrada.');
    }
    const res = await this.ruleModel.deleteOne({ _id: ruleId, userId }).exec();
    if (!res.deletedCount) {
      throw new NotFoundException('Regra de privacidade não encontrada.');
    }
    return { deleted: true };
  }

  async resolveForSignal(
    userId: string,
    input: { rawHint?: string | null; sanitizedText: string; extractedHost: string | null },
  ) {
    const rules = await this.listRules(userId);
    return matchPrivacyRule(input, rules);
  }
}
