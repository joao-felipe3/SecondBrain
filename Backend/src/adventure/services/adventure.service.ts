import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SettingsService } from '../../settings/settings.service';
import { CharacterService } from '../../gamification/services/character.service';
import { AdventureRegionFinishedEvent, DomainEventBus, DomainEvents } from '../../shared/events';
import type {
  Bonds,
  CampaignState,
  Ending,
  Mark,
  QuestKind,
  Random,
  RegionId,
} from '../adventure.types';
import { chainOf } from '../content/chain.content';
import { CURRENT_STORY } from '../content/forest';
import { REGION_ORDER, contentOf } from '../content/regions';
import {
  addHerbs,
  brewPotion,
  completeFocus,
  endingOfRegion,
  endingStory,
  enterRegion,
  lampMatters,
  lightLamp,
  mapStops,
  newCampaign,
  resolveDecision,
  revealedShare,
  viewDecision,
} from '../rules/campaign.util';
import { campaignProgressOf, type CampaignProgressView } from '../rules/campaign-progress.util';
import { keepVigil, resumeLines, vigilLine } from '../rules/habits.util';
import { leavePlace, placeOf, placesOf, visitPlace, type PlaceView } from '../rules/places.util';
import { AdventureState, type AdventureQuest, type StoredCamp } from '../schemas/adventure-state.schema';

export interface AdventureView {
  region: RegionId;
  /** a região que se abre quando esta termina */
  nextRegion: RegionId | null;
  stock: number;
  stockCap: number | null;
  /** há algo que só a lamparina acesa mostra no próximo foco */
  lampHelps: boolean;
  focusDone: number;
  length: number;
  revealed: number;
  stops: ReturnType<typeof mapStops>;
  herbs: number;
  /** o que cabe na bolsa; nulo é sem limite */
  herbCap: number | null;
  potions: number;
  marks: Mark[];
  bonds: Bonds;
  lampLit: boolean;
  quest: AdventureQuest | null;
  camp: StoredCamp | null;
  decision: ReturnType<typeof viewDecision>;
  ending: Ending | null;
  /** os lugares das regiões já visitadas */
  places: PlaceView[];
  /** a região do lugar que está sendo visitado, para o palco do foco */
  outing: RegionId | null;
  /** conversas com o personagem querido já ouvidas */
  partnerTalks: number;
}

export interface FinishedFocus {
  sessionId: string;
  taskId: string | null;
  /** estudo da Academia: vale para a quest ativa, sem conferir a tarefa */
  anyTask?: boolean;
}

const DUPLICATE_KEY = 11000;
/** "O Retorno" (AV38): dois dias ou mais sem nenhum foco */
const AWAY_MS = 2 * 24 * 60 * 60 * 1000;

@Injectable()
export class AdventureService {
  /** o dado; os testes podem fixá-lo */
  random: Random = Math.random;

  /** o relógio; os testes podem fixá-lo */
  now = (): Date => new Date();

  constructor(
    @InjectModel(AdventureState.name) private readonly states: Model<AdventureState>,
    private readonly character: CharacterService,
    private readonly events: DomainEventBus,
    private readonly settings: SettingsService,
  ) {}

  async getView(userId: string): Promise<AdventureView> {
    return this.view(await this.load(userId));
  }

  async getCampaignProgress(userId: string): Promise<CampaignProgressView> {
    const doc = await this.states
      .findOne({ userId: String(userId) })
      .select('region focusDone marks version endingId pendingDecision camp')
      .lean<AdventureState>()
      .exec();
    return campaignProgressOf(doc);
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
    const now = this.now();
    const away = !!doc.lastFocusAt && now.getTime() - doc.lastFocusAt.getTime() >= AWAY_MS;
    const vigil = keepVigil(doc.vigil, now);
    if (!doc.quest || (!focus.anyTask && doc.quest.taskId !== focus.taskId)) {
      // a volta só é contada num foco da aventura: até lá, a ausência fica guardada
      await this.states.updateOne(
        { userId: String(userId) },
        { $set: { vigil, ...(away ? {} : { lastFocusAt: now }) } },
      );
      return false;
    }
    if (doc.processedSessions.includes(focus.sessionId)) return false;

    const { state, camp } = completeFocus(campaignOf(doc), doc.quest.kind, this.random, away);
    const kept = vigilLine(vigil, doc.vigilTold);
    const resumed = !!focus.taskId && doc.interruptedTask === focus.taskId;
    const extra = [
      ...(kept ? [kept] : []),
      ...(resumed ? resumeLines(state.region ?? 'forest', this.random) : []),
    ];
    if (extra.length) {
      const scene = camp.scene ?? { title: 'Acampamento', lines: [], boss: false };
      camp.scene = { ...scene, lines: [...scene.lines, ...extra] };
    }
    const result = await this.states.updateOne(
      { userId: String(userId), processedSessions: { $ne: String(focus.sessionId) } },
      {
        $set: {
          ...state,
          lastFocusAt: now,
          vigil,
          ...(kept ? { vigilTold: vigil.day } : {}),
          ...(resumed ? { interruptedTask: null } : {}),
          camp: { ...camp, outcome: null },
          ...(camp.ending ? { endingId: camp.ending.id } : {}),
        },
        $push: { processedSessions: { $each: [String(focus.sessionId)], $slice: -100 } },
      },
    );
    if (result.modifiedCount === 0) return false;
    if (camp.ending) this.announceEnding(userId, state.region ?? 'forest', camp.ending, state.marks);
    return true;
  }

  /** Um foco largado no meio: nada acontece agora, só fica guardado qual tarefa ficou para retomar. */
  async onFocusInterrupted(userId: string, taskId: string | null): Promise<void> {
    if (!taskId) return;
    await this.load(userId);
    await this.states.updateOne({ userId: String(userId) }, { $set: { interruptedTask: taskId } });
  }

  async decide(userId: string, optionId: string | null): Promise<AdventureView> {
    const doc = await this.load(userId);
    const gentle = !!(await this.settings.getSettings(userId).catch(() => null))?.gentleMode;
    const { state, ...outcome } = this.rule(() =>
      resolveDecision(campaignOf(doc), optionId, this.random, gentle),
    );
    return this.save(userId, { ...state, camp: doc.camp ? { ...doc.camp, outcome } : null });
  }

  /** Terminada a região, a campanha segue para a próxima. */
  async travel(userId: string): Promise<AdventureView> {
    const doc = await this.load(userId);
    const next = nextRegion(doc);
    if (!next) throw new BadRequestException('Ainda não há para onde seguir.');
    const state = enterRegion(campaignOf(doc), next);
    return this.save(userId, { ...state, camp: null, endingId: null });
  }

  /** Ir a um lugar antigo, ou voltar à trilha com `null`; o que já foi visto lá fica. */
  async goTo(userId: string, placeId: string | null): Promise<AdventureView> {
    const doc = await this.load(userId);
    const state = campaignOf(doc);
    const { outing } = this.rule(() =>
      placeId === null ? leavePlace(state) : visitPlace(state, placeId, !!doc.endingId),
    );
    return this.save(userId, { outing });
  }

  /** Só guarda até onde a história dele foi contada; repetir ou chegar fora de ordem não volta atrás. */
  async hearPartner(userId: string, chapter: number): Promise<AdventureView> {
    await this.load(userId);
    await this.states.updateOne({ userId: String(userId) }, { $max: { partnerTalks: chapter } });
    return this.getView(userId);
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

  /** Ervas de fora da campanha (Quest de Recuperação). Devolve quantas couberam na bolsa. */
  async gainHerbs(userId: string, amount: number): Promise<number> {
    const doc = await this.load(userId);
    const herbs = addHerbs(campaignOf(doc), amount);
    await this.states.updateOne({ userId: String(userId) }, { $set: { herbs } });
    return herbs - doc.herbs;
  }

  /** Só gasta a poção se ela recuperar alguma coisa. */
  async drink(userId: string): Promise<AdventureView & { restored: number }> {
    const doc = await this.load(userId);
    if (doc.potions < 1) throw new BadRequestException('Você não tem poção.');
    const { potionSanity } = contentOf(campaignOf(doc)).tuning;
    const restored = await this.character.restoreSanity(userId, potionSanity, {
      source: 'app',
      cause: 'potion',
    });
    if (restored <= 0) throw new BadRequestException('A sua Sanidade não precisa de poção agora.');
    return { ...(await this.save(userId, { potions: doc.potions - 1 })), restored };
  }

  private announceEnding(userId: string, region: RegionId, ending: Ending, marks: Mark[]): void {
    const { id: endingId, title, relic } = ending;
    this.events.publish(
      DomainEvents.AdventureRegionFinished,
      new AdventureRegionFinishedEvent(String(userId), {
        region,
        endingId,
        title,
        relic,
        story: endingStory(ending, chainOf(region, marks)),
      }),
    );
  }

  private async load(userId: string): Promise<AdventureState> {
    const owner = String(userId);
    const found = await this.states.findOne({ userId: owner }).lean<AdventureState>().exec();
    if (found) return found;
    const { version, herbs, bonds } = newCampaign();
    try {
      await this.states.create({ userId: owner, version, herbs, bonds });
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
    const { tuning } = contentOf(state);
    return {
      region: state.region ?? 'forest',
      nextRegion: nextRegion(doc),
      stock: state.stock ?? 0,
      stockCap: tuning.stock?.cap ?? null,
      lampHelps: !state.lampLit && lampMatters(state),
      focusDone: state.focusDone,
      length: tuning.length,
      revealed: revealedShare(state),
      stops: mapStops(state),
      herbs: state.herbs,
      herbCap: tuning.herbCap,
      potions: state.potions,
      marks: state.marks,
      bonds: state.bonds,
      lampLit: state.lampLit,
      quest: doc.quest ?? null,
      camp: doc.camp ?? null,
      decision: viewDecision(state),
      ending: doc.endingId ? endingOfRegion(state, doc.endingId) : null,
      places: placesOf(state, !!doc.endingId),
      outing: (state.outing && placeOf(state.outing)?.region) || null,
      partnerTalks: doc.partnerTalks ?? 0,
    };
  }
}

/** só se segue viagem depois do final, com a última escolha respondida */
function nextRegion(doc: AdventureState): RegionId | null {
  if (!doc.endingId || doc.pendingDecision) return null;
  return REGION_ORDER[REGION_ORDER.indexOf(doc.region ?? 'forest') + 1] ?? null;
}

function campaignOf(doc: AdventureState): CampaignState {
  // quem já tinha andado na floresta antes da versão 2 termina na história em que começou
  const version = doc.version ?? (doc.focusDone > 0 ? 1 : CURRENT_STORY);
  const region: Partial<CampaignState> = doc.region
    ? {
        region: doc.region,
        stock: doc.stock ?? 0,
        enough: doc.enough ?? 0,
        word: doc.word ?? 0,
        memory: doc.memory ?? 0,
        ribbons: doc.ribbons ?? {},
        answers: doc.answers ?? {},
        seen: [...(doc.seen ?? [])],
        side: doc.side ?? null,
      }
    : {};
  return {
    ...region,
    version,
    ...(doc.returns ? { returns: doc.returns } : {}),
    ...(doc.outing ? { outing: doc.outing } : {}),
    ...(doc.places ? { places: doc.places } : {}),
    focusDone: doc.focusDone,
    herbs: doc.herbs,
    potions: doc.potions,
    marks: [...doc.marks],
    bonds: doc.bonds ?? newCampaign(version).bonds,
    pendingDecision: doc.pendingDecision ?? null,
    lampLit: doc.lampLit,
  };
}
