import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CharacterService } from '../../gamification/services/character.service';
import { AdventureRegionFinishedEvent, DomainEventBus, DomainEvents } from '../../shared/events';
import type { CampaignState, Ending, QuestKind, Random } from '../adventure.types';
import { FOREST_ENDINGS, FOREST_TUNING } from '../content/forest.content';
import {
  brewPotion,
  completeFocus,
  endingStory,
  lightLamp,
  mapStops,
  newCampaign,
  resolveDecision,
  revealedShare,
  viewDecision,
} from '../rules/campaign.util';
import { AdventureState, type AdventureQuest, type StoredCamp } from '../schemas/adventure-state.schema';

export interface AdventureView {
  region: 'forest';
  focusDone: number;
  length: number;
  revealed: number;
  stops: ReturnType<typeof mapStops>;
  herbs: number;
  potions: number;
  lampLit: boolean;
  quest: AdventureQuest | null;
  camp: StoredCamp | null;
  decision: ReturnType<typeof viewDecision>;
  ending: Ending | null;
}

export interface FinishedFocus {
  sessionId: string;
  taskId: string | null;
}

const DUPLICATE_KEY = 11000;

@Injectable()
export class AdventureService {
  /** o dado; os testes podem fixá-lo */
  random: Random = Math.random;

  constructor(
    @InjectModel(AdventureState.name) private readonly states: Model<AdventureState>,
    private readonly character: CharacterService,
    private readonly events: DomainEventBus,
  ) {}

  async getView(userId: string): Promise<AdventureView> {
    return this.view(await this.load(userId));
  }

  async chooseQuest(userId: string, kind: QuestKind, taskId: string): Promise<AdventureView> {
    return this.save(userId, { quest: { kind, taskId: String(taskId) } });
  }

  async clearQuest(userId: string): Promise<AdventureView> {
    return this.save(userId, { quest: null });
  }

  /**
   * Um foco terminado na tarefa da quest abre um acampamento. A mesma sessão nunca conta duas vezes; sem quest, ou em
   * outra tarefa, o foco segue como antes, sem aventura.
   */
  async onFocusFinished(userId: string, focus: FinishedFocus): Promise<boolean> {
    const doc = await this.load(userId);
    if (!doc.quest || doc.quest.taskId !== focus.taskId) return false;
    if (doc.processedSessions.includes(focus.sessionId)) return false;

    const { state, camp } = completeFocus(campaignOf(doc), doc.quest.kind, this.random);
    const result = await this.states.updateOne(
      { userId: String(userId), processedSessions: { $ne: String(focus.sessionId) } },
      {
        $set: {
          ...state,
          camp: { ...camp, outcome: null },
          ...(camp.ending ? { endingId: camp.ending.id } : {}),
        },
        $push: { processedSessions: { $each: [String(focus.sessionId)], $slice: -100 } },
      },
    );
    if (result.modifiedCount === 0) return false;
    if (camp.ending) this.announceEnding(userId, camp.ending);
    return true;
  }

  async decide(userId: string, optionId: string | null): Promise<AdventureView> {
    const doc = await this.load(userId);
    const result = this.rule(() => resolveDecision(campaignOf(doc), optionId, this.random));
    const outcome = { text: result.text, roll: result.roll, success: result.success };
    return this.save(userId, { ...result.state, camp: doc.camp ? { ...doc.camp, outcome } : null });
  }

  async lightLamp(userId: string): Promise<AdventureView> {
    const doc = await this.load(userId);
    return this.save(
      userId,
      this.rule(() => lightLamp(campaignOf(doc))),
    );
  }

  async brew(userId: string): Promise<AdventureView> {
    const doc = await this.load(userId);
    return this.save(
      userId,
      this.rule(() => brewPotion(campaignOf(doc))),
    );
  }

  /** Só gasta a poção se ela recuperar alguma coisa. */
  async drink(userId: string): Promise<AdventureView & { restored: number }> {
    const doc = await this.load(userId);
    if (doc.potions < 1) throw new BadRequestException('Você não tem poção.');
    const restored = await this.character.restoreSanity(userId, FOREST_TUNING.potionSanity);
    if (restored <= 0) throw new BadRequestException('A sua Sanidade não precisa de poção agora.');
    return { ...(await this.save(userId, { potions: doc.potions - 1 })), restored };
  }

  private announceEnding(userId: string, ending: Ending): void {
    const { id: endingId, title, relic } = ending;
    this.events.publish(
      DomainEvents.AdventureRegionFinished,
      new AdventureRegionFinishedEvent(String(userId), {
        region: 'forest',
        endingId,
        title,
        relic,
        story: endingStory(ending),
      }),
    );
  }

  private async load(userId: string): Promise<AdventureState> {
    const owner = String(userId);
    const found = await this.states.findOne({ userId: owner }).lean<AdventureState>().exec();
    if (found) return found;
    try {
      await this.states.create({ userId: owner, herbs: newCampaign().herbs });
    } catch (error) {
      if ((error as { code?: number })?.code !== DUPLICATE_KEY) throw error;
    }
    return (await this.states.findOne({ userId: owner }).lean<AdventureState>().exec())!;
  }

  private async save(userId: string, patch: Partial<AdventureState>): Promise<AdventureView> {
    await this.load(userId);
    await this.states.updateOne({ userId: String(userId) }, { $set: patch });
    return this.getView(userId);
  }

  /** As regras avisam com `Error`; para a API isso é um pedido inválido. */
  private rule<T>(apply: () => T): T {
    try {
      return apply();
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  private view(doc: AdventureState): AdventureView {
    const state = campaignOf(doc);
    return {
      region: 'forest',
      focusDone: state.focusDone,
      length: FOREST_TUNING.length,
      revealed: revealedShare(state),
      stops: mapStops(state),
      herbs: state.herbs,
      potions: state.potions,
      lampLit: state.lampLit,
      quest: doc.quest ?? null,
      camp: doc.camp ?? null,
      decision: viewDecision(state),
      ending: doc.endingId ? FOREST_ENDINGS[doc.endingId] : null,
    };
  }
}

function campaignOf(doc: AdventureState): CampaignState {
  return {
    focusDone: doc.focusDone,
    herbs: doc.herbs,
    potions: doc.potions,
    marks: [...doc.marks],
    pendingDecision: doc.pendingDecision ?? null,
    lampLit: doc.lampLit,
  };
}
