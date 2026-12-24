import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { WellbeingEntryDto, WellbeingSettingsDto } from './wellbeing.dto';
import { WellbeingEntry, WellbeingSettings } from './wellbeing.schema';

/** O aparelho guarda 120 dias (as contas olham 7) e a primeira pesagem, que é a base. */
const RECENT_MS = 120 * 24 * 60 * 60 * 1000;

const toEntry = (row: WellbeingEntry): WellbeingEntryDto => ({
  id: row.entryId,
  at: row.at,
  kind: row.kind,
  value: row.value,
  ...(row.activity ? { activity: row.activity } : {}),
  ...(row.source ? { source: row.source } : {}),
});

@Injectable()
export class WellbeingService {
  constructor(
    @InjectModel(WellbeingEntry.name) private readonly entries: Model<WellbeingEntry>,
    @InjectModel(WellbeingSettings.name) private readonly settings: Model<WellbeingSettings>,
  ) {}

  /** `settings: null` = nunca foram salvas aqui. */
  async view(userId: string, now = Date.now()) {
    const since = now - RECENT_MS;
    const [recent, firstWeight, settings] = await Promise.all([
      this.entries
        .find({ userId, at: { $gte: since } })
        .sort({ at: 1 })
        .lean<WellbeingEntry[]>()
        .exec(),
      this.entries.findOne({ userId, kind: 'weight' }).sort({ at: 1 }).lean<WellbeingEntry>().exec(),
      this.settings.findOne({ userId }).lean().exec(),
    ]);
    const rows = firstWeight && firstWeight.at < since ? [firstWeight, ...recent] : recent;
    return {
      entries: rows.map(toEntry),
      settings: settings
        ? { bodyFollowsLogs: settings.bodyFollowsLogs, baselineKg: settings.baselineKg ?? null }
        : null,
    };
  }

  /** Repetir o envio não duplica: o id vem do aparelho. */
  async add(userId: string, entries: WellbeingEntryDto[]): Promise<{ saved: number }> {
    if (entries.length === 0) return { saved: 0 };
    const result = await this.entries.bulkWrite(
      entries.map(({ id, at, kind, value, activity, source }) => ({
        updateOne: {
          filter: { userId, entryId: id },
          update: {
            $setOnInsert: {
              at,
              kind,
              value,
              ...(activity ? { activity } : {}),
              ...(source ? { source } : {}),
            },
          },
          upsert: true,
        },
      })),
    );
    return { saved: result.upsertedCount };
  }

  async saveSettings(userId: string, dto: WellbeingSettingsDto): Promise<void> {
    const { bodyFollowsLogs, baselineKg = null } = dto;
    await this.settings
      .updateOne({ userId }, { $set: { bodyFollowsLogs, baselineKg } }, { upsert: true })
      .exec();
  }

  /** "Apagar registros": sai tudo, sem lixeira. */
  async clear(userId: string): Promise<void> {
    await this.entries.deleteMany({ userId }).exec();
    await this.settings.deleteMany({ userId }).exec();
  }
}
